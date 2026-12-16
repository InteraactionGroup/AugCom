import {FR, TranslationKey} from './locales/fr';
import {interpolate, TranslationParams} from './interpolate';

/**
 * Erreur dont le texte est traduit à l'affichage : `key` et `params` donnent le texte dans
 * la langue de l'interface (`I18nService.describeError`), `path` situe la valeur fautive
 * dans un fichier ou une grille (`pages[1].tiles[3]…`, identique dans toutes les langues).
 * `message` est le texte français, pour les journaux et les tests.
 */
export class TranslatableError extends Error {
  constructor(readonly key: TranslationKey, readonly params: TranslationParams = {}, readonly path = '') {
    super((path ? `${path} : ` : '') + interpolate(FR[key], params));
    this.name = 'TranslatableError';
  }
}
