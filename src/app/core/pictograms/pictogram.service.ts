import {DOCUMENT, inject, Injectable, InjectionToken, signal} from '@angular/core';
import {PICTOGRAM_ROOT} from '../media/image-url.service';
import {parseCatalog, parseIndex, PictogramCatalog, PictogramIndex} from './pictogram-catalog';
import {matchFiles, matchWords, PictogramMatch, searchPictograms} from './pictogram-search';
import {SearchRequest, SearchResponse} from './pictogram-search.protocol';
import {matchVerbForms} from './verb-match';

/**
 * Fabrique du worker de recherche ; `null` → recherche sur le fil principal (navigateur
 * sans Web Worker, tests).
 */
export const PICTOGRAM_SEARCH_WORKER = new InjectionToken<() => Worker | null>('PICTOGRAM_SEARCH_WORKER', {
  providedIn: 'root',
  factory: () => () => typeof Worker === 'undefined'
    ? null
    : new Worker(new URL('./pictogram-search.worker', import.meta.url), {type: 'module'}),
});

/**
 * - `idle` : pas encore demandé ;
 * - `missing` : aucun paquet installé (pas de `catalogue.json`) — les cases s'affichent alors
 *   sans image ;
 * - `installed` : catalogue lu ;
 * - `error` : catalogue illisible.
 */
export type PictogramPackState = 'idle' | 'loading' | 'installed' | 'missing' | 'error';

/**
 * Paquet de pictogrammes : catalogue (chargé à la demande, une fois), recherche par mot-clé
 * dans un Web Worker (les index ne sont chargés qu'à la première recherche).
 */
@Injectable({providedIn: 'root'})
export class PictogramService {
  private readonly document = inject(DOCUMENT);
  private readonly createWorker = inject(PICTOGRAM_SEARCH_WORKER);

  private readonly stateSignal = signal<PictogramPackState>('idle');
  private readonly catalogSignal = signal<PictogramCatalog | null>(null);
  readonly state = this.stateSignal.asReadonly();
  readonly catalog = this.catalogSignal.asReadonly();
  readonly error = signal<unknown>(null);

  private loading?: Promise<void>;
  private worker?: Worker | null;
  private nextId = 1;
  private readonly pending = new Map<number, {resolve: (response: SearchResponse) => void; reject: (error: Error) => void}>();
  private readonly localIndexes = new Map<string, Promise<PictogramIndex>>();

  /** Adresse absolue d'un fichier du paquet. */
  url(path: string): string {
    return new URL(`${PICTOGRAM_ROOT}/${path}`, this.document.baseURI).href;
  }

  /** Lit `catalogue.json` (une seule fois ; `reload` pour relire après une installation). */
  load(reload = false): Promise<void> {
    if (!this.loading || reload) {
      this.loading = this.readCatalog();
    }
    return this.loading;
  }

  /**
   * Cherche un mot dans les bibliothèques installées (toutes, ou celles de `libraries`).
   * Une nouvelle recherche n'annule pas la précédente : l'appelant garde la dernière réponse.
   */
  async search(query: string, language: string, libraries?: readonly string[], limit = 60): Promise<PictogramMatch[]> {
    if (!query.trim()) return [];
    return (await this.ask(query, language, libraries, limit)).matches;
  }

  /**
   * Pictogramme de chaque mot qui en a un de même nom (voir `matchWords`) et, en français,
   * celui de l'infinitif des formes conjuguées (voir `matchVerbForms`). Les images de la
   * bibliothèque `preferred` passent avant celles des autres.
   */
  async match(words: string[], language: string, preferred: string | null = null): Promise<Required<Pick<SearchResponse, 'words' | 'verbs'>>> {
    const {words: same, verbs} = words.length ? await this.ask(words, language, undefined, 0, preferred) : {};
    return {words: same ?? new Map(), verbs: verbs ?? new Map()};
  }

  /** Pictogrammes dont le fichier porte l'un de ces noms (sans extension). */
  async findFiles(names: string[]): Promise<Map<string, PictogramMatch>> {
    return (names.length ? (await this.ask(names, '', undefined, 0, null, true)).words : undefined) ?? new Map();
  }

  private async ask(query: string | string[], language: string, libraries?: readonly string[], limit = 0, preferred: string | null = null,
                    files = false): Promise<Omit<SearchResponse, 'id'>> {
    await this.load();
    const catalog = this.catalogSignal();
    if (!catalog) return {matches: []};
    const chosen = catalog.libraries.filter(library => !libraries || libraries.includes(library.id))
      .sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred));
    const request: SearchRequest = {
      id: this.nextId++, query, files, language, limit,
      libraries: chosen.map(library => ({id: library.id, indexUrl: this.url(`${library.id}/index.json`)})),
    };
    const worker = this.getWorker();
    if (!worker) {
      const indexes = await Promise.all(request.libraries.map(library => this.loadIndexHere(library.id, library.indexUrl)));
      if (files) return {matches: [], words: matchFiles(indexes, query as string[])};
      return Array.isArray(query)
        ? {matches: [], words: matchWords(indexes, query, language), verbs: language === 'fr' ? matchVerbForms(indexes, query) : undefined}
        : {matches: searchPictograms(indexes, query, language, limit)};
    }
    return new Promise((resolve, reject) => {
      this.pending.set(request.id, {resolve, reject});
      worker.postMessage(request);
    });
  }

  private async readCatalog(): Promise<void> {
    this.stateSignal.set('loading');
    this.error.set(null);
    try {
      const response = await fetch(this.url('catalogue.json'), {cache: 'no-cache'});
      if (response.status === 404) {
        this.catalogSignal.set(null);
        this.stateSignal.set('missing');
        return;
      }
      if (!response.ok) throw new Error(`catalogue.json : ${response.status}`);
      this.catalogSignal.set(parseCatalog(await response.json()));
      this.stateSignal.set('installed');
    } catch (error) {
      // Hors ligne sans catalogue en cache, ou serveur qui renvoie autre chose (page HTML…).
      this.catalogSignal.set(null);
      this.error.set(error);
      this.stateSignal.set(error instanceof SyntaxError ? 'missing' : 'error');
    }
  }

  private getWorker(): Worker | null {
    if (this.worker === undefined) {
      try {
        this.worker = this.createWorker();
      } catch {
        this.worker = null;
      }
      this.worker?.addEventListener('message', ({data}: MessageEvent<SearchResponse>) => {
        const pending = this.pending.get(data.id);
        if (!pending) return;
        this.pending.delete(data.id);
        if (data.error) pending.reject(new Error(data.error));
        else pending.resolve(data);
      });
    }
    return this.worker;
  }

  private loadIndexHere(library: string, url: string): Promise<PictogramIndex> {
    let index = this.localIndexes.get(url);
    if (!index) {
      index = fetch(url).then(response => {
        if (!response.ok) throw new Error(`${url} : ${response.status}`);
        return response.json() as Promise<unknown>;
      }).then(json => parseIndex(json, library));
      index.catch(() => this.localIndexes.delete(url));
      this.localIndexes.set(url, index);
    }
    return index;
  }
}
