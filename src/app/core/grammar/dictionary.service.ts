import {Injectable} from '@angular/core';
import {Language} from '../i18n/i18n.service';
import {dictionaryEntries, DictionaryEntry, dictionaryQuery, DictionaryRow} from './dictionary';

const ENDPOINT = 'https://kaiko.getalp.org/sparql';
const TIMEOUT_MS = 10_000;

/**
 * Formes d'un mot d'après DBnary (données du Wiktionnaire, service du LIG). Seul appel
 * d'AugCom à un serveur extérieur : uniquement à la demande, et seul le mot est envoyé.
 */
@Injectable({providedIn: 'root'})
export class DictionaryService {
  /** Rejette si le service est injoignable, trop lent ou répond autre chose que prévu. */
  async lookup(word: string, language: Language): Promise<DictionaryEntry[]> {
    const response = await fetch(`${ENDPOINT}?${new URLSearchParams({query: dictionaryQuery(word, language)})}`, {
      headers: {Accept: 'application/sparql-results+json'},
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`DBnary : HTTP ${response.status}`);
    const data = await response.json() as {results: {bindings: Record<string, {value: string}>[]}};
    const rows = data.results.bindings.map((binding): DictionaryRow =>
      Object.fromEntries(Object.entries(binding).map(([name, {value}]) => [name, value])));
    return dictionaryEntries(rows, language);
  }
}
