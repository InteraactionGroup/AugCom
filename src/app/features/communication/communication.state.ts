import {computed, inject, Injectable, signal} from '@angular/core';
import {agreedForm, availableTenses, TenseChoice, Word} from '../../core/grammar/agreement';
import {contract} from '../../core/grammar/contraction';
import {elide, joinWords} from '../../core/grammar/elision';
import {I18nService} from '../../core/i18n/i18n.service';
import {ImageRef, InteractionKind, Page, Tile, WordForm} from '../../core/model/board.model';
import {SpeechService} from '../../core/speech/speech.service';
import {WorkspaceService} from '../../core/storage/workspace.service';

/** Un mot de la barre de phrase ; sa nature et sa grammaire règlent l'accord des mots suivants. */
export interface SentenceItem extends Word {
  /** Identifiant propre à l'élément (un même mot peut figurer deux fois). */
  key: number;
  tileId: string;
  text: string;
  spoken: string;
  image: ImageRef | null;
}

/** Pas de réglage du volume par les actions `volumeUp` / `volumeDown`. */
const VOLUME_STEP = 0.1;

/**
 * État de l'écran de communication (une instance par écran) : page affichée et chemin
 * parcouru dans les dossiers, phrase en cours, son coupé, formes proposées.
 *
 * Reprend le comportement de la v1 (`TileComponent.action`, `HistoricService`) : un clic
 * exécute les actions de la case puis ouvre son dossier ; l'appui long montre les autres
 * formes du mot. Le chemin est une vraie pile (correction du bug `window.length` de la v1).
 */
@Injectable()
export class CommunicationState {
  private readonly workspace = inject(WorkspaceService);
  private readonly speech = inject(SpeechService);
  private readonly i18n = inject(I18nService);
  private nextKey = 1;

  /** Pages ouvertes depuis l'accueil de la grille (vide = accueil). */
  private readonly path = signal<string[]>([]);

  readonly sentence = signal<SentenceItem[]>([]);
  /** Phrase telle qu'elle est écrite et lue, élisions et contractions faites ; `sentence` garde les mots choisis. */
  readonly shownSentence = computed(() => (this.agreement() && this.i18n.language() === 'fr' ? contract(elide(this.sentence())) : this.sentence()));
  readonly muted = signal(false);
  /** Case dont on montre les autres formes (fenêtre), ou `null`. */
  readonly formsTile = signal<Tile | null>(null);

  /** Page affichée : dernière page du chemin encore présente dans la grille, sinon l'accueil. */
  readonly page = computed<Page | null>(() => {
    const board = this.workspace.board();
    if (!board) return null;
    const path = this.path();
    for (let i = path.length - 1; i >= 0; i--) {
      const page = board.pages.find(item => item.id === path[i]);
      if (page) return page;
    }
    return board.pages.find(item => item.id === board.homePageId) ?? board.pages[0];
  });

  private readonly agreement = computed(() => this.workspace.settings().grammar.agreement);
  /** Temps que la grille sait conjuguer (aucun si l'accord est désactivé dans les réglages). */
  readonly tenses = computed(() => (this.agreement() ? availableTenses(this.workspace.board()?.pages.flatMap(page => page.tiles) ?? []) : []));
  /** Temps à proposer sur la page affichée : aucun si elle n'a pas de verbe à conjuguer. */
  readonly pageTenses = computed(() => (this.agreement() ? availableTenses(this.page()?.tiles ?? []) : []));
  private readonly chosenTense = signal<TenseChoice>('present');
  readonly tense = computed(() => (this.tenses().includes(this.chosenTense()) ? this.chosenTense() : 'present'));

  /**
   * Forme montrée par chaque case de la page, accordée à la phrase en cours. Elle se déduit
   * de la phrase : effacer un mot suffit à la corriger.
   */
  private readonly shownForms = computed(() => new Map((this.page()?.tiles ?? []).map(tile => [tile.id, this.agree(tile)])));

  readonly atHome = computed(() => {
    const board = this.workspace.board();
    return !board || this.page()?.id === board.homePageId;
  });

  formOf(tile: Tile): WordForm {
    return this.shownForms().get(tile.id) ?? tile.forms[0];
  }

  chooseTense(tense: TenseChoice): void {
    this.chosenTense.set(tense);
  }

  /** Exécute les actions d'une interaction sur une case, puis ouvre son dossier (clic seulement). */
  trigger(tile: Tile, kind: InteractionKind): void {
    // Lue avant les actions : ajouter le mot à la phrase change déjà la forme des cases.
    const form = this.formOf(tile);
    for (const action of tile.interactions[kind]) {
      switch (action) {
        case 'display':
          this.addToSentence(tile, form);
          break;
        case 'speak':
          this.say(this.spokenText(form));
          break;
        case 'showForms':
          if (tile.forms.length > 1) this.formsTile.set(tile);
          break;
        case 'back':
          this.back();
          break;
        case 'home':
          this.home();
          break;
        case 'volumeUp':
          this.changeVolume(VOLUME_STEP);
          break;
        case 'volumeDown':
          this.changeVolume(-VOLUME_STEP);
          break;
        case 'mute':
          this.muted.update(muted => !muted);
          break;
      }
    }
    if (kind === 'click' && tile.targetPageId) {
      this.open(tile.targetPageId);
    }
  }

  /** Choix d'une forme dans la fenêtre des formes : elle est affichée et prononcée. */
  chooseForm(tile: Tile, form: WordForm): void {
    this.formsTile.set(null);
    this.addToSentence(tile, form);
    this.say(this.spokenText(form));
  }

  open(pageId: string): void {
    this.path.update(path => [...path, pageId]);
  }

  back(): void {
    this.path.update(path => path.slice(0, -1));
  }

  home(): void {
    this.path.set([]);
  }

  speakSentence(): void {
    this.say(joinWords(this.shownSentence().map(item => item.spoken)));
  }

  speakItem(item: SentenceItem): void {
    this.say(item.spoken);
  }

  removeLast(): void {
    this.sentence.update(items => items.slice(0, -1));
  }

  clear(): void {
    this.sentence.set([]);
    this.speech.stop();
  }

  private agree(tile: Tile): WordForm {
    const [first] = tile.forms;
    if (!this.agreement()) return first;
    const form = agreedForm(tile, this.sentence(), this.tense());
    // Une forme sans image garde celle de la case : le pictogramme ne disparaît pas en cours de phrase.
    return form.image || !first.image ? form : {...form, image: first.image};
  }

  private addToSentence(tile: Tile, form: WordForm): void {
    const item: SentenceItem = {
      key: this.nextKey++,
      tileId: tile.id,
      text: form.text,
      spoken: this.spokenText(form),
      image: form.image,
      partOfSpeech: tile.partOfSpeech,
      grammar: form.grammar,
    };
    this.sentence.update(items => [...items, item]);
  }

  private say(text: string): void {
    this.speech.speak(text, this.workspace.settings().speech, this.i18n.language(), this.muted());
  }

  private spokenText(form: WordForm): string {
    return form.spokenText ?? form.text;
  }

  private changeVolume(delta: number): void {
    this.workspace.updateSettings(settings => {
      settings.speech.volume = Math.round(Math.min(1, Math.max(0, settings.speech.volume + delta)) * 10) / 10;
    });
  }
}
