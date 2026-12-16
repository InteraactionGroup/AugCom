/// <reference lib="webworker" />
import {parseIndex, PictogramIndex} from './pictogram-catalog';
import {matchFiles, matchWords, searchPictograms} from './pictogram-search';
import {SearchRequest, SearchResponse} from './pictogram-search.protocol';
import {matchVerbForms} from './verb-match';

/**
 * Recherche dans un Web Worker : les index (plusieurs Mo de JSON) sont téléchargés, lus et
 * parcourus hors du fil principal, l'interface reste fluide pendant la frappe.
 */
const indexes = new Map<string, Promise<PictogramIndex>>();

function loadIndex(library: string, url: string): Promise<PictogramIndex> {
  let index = indexes.get(url);
  if (!index) {
    index = fetch(url)
      .then(response => {
        if (!response.ok) throw new Error(`${url} : ${response.status}`);
        return response.json() as Promise<unknown>;
      })
      .then(json => parseIndex(json, library));
    index.catch(() => indexes.delete(url));
    indexes.set(url, index);
  }
  return index;
}

addEventListener('message', async ({data}: MessageEvent<SearchRequest>) => {
  try {
    const loaded = await Promise.all(data.libraries.map(library => loadIndex(library.id, library.indexUrl)));
    const response: SearchResponse = data.files
      ? {id: data.id, matches: [], words: matchFiles(loaded, data.query as string[])}
      : Array.isArray(data.query)
      ? {
        id: data.id, matches: [], words: matchWords(loaded, data.query, data.language),
        verbs: data.language === 'fr' ? matchVerbForms(loaded, data.query) : undefined,
      }
      : {id: data.id, matches: searchPictograms(loaded, data.query, data.language, data.limit)};
    postMessage(response);
  } catch (error) {
    const response: SearchResponse = {id: data.id, matches: [], error: error instanceof Error ? error.message : String(error)};
    postMessage(response);
  }
});
