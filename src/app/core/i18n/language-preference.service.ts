import {computed, DOCUMENT, effect, inject, Injectable, untracked} from '@angular/core';
import {WorkspaceService} from '../storage/workspace.service';
import {I18nService, Language, LANGUAGES} from './i18n.service';

/**
 * Clé `localStorage` de la dernière langue affichée : sert au premier affichage (script de
 * `index.html` et démarrage), avant le chargement du profil. La référence reste le profil.
 */
export const LANGUAGE_CACHE_KEY = 'augcom.language';

/** Première langue de l'application trouvée dans les préférences du navigateur, sinon le français. */
export function detectLanguage(candidates: readonly string[]): Language {
  for (const candidate of candidates) {
    const base = candidate.toLowerCase().split(/[-_]/)[0];
    if (LANGUAGES.includes(base as Language)) {
      return base as Language;
    }
  }
  return 'fr';
}

/**
 * Langue de l'interface, réglage du profil (`settings.language`).
 *
 * - Au démarrage : dernière langue affichée sur cet appareil, sinon langue du navigateur ;
 *   c'est aussi la langue du profil créé au premier lancement.
 * - Profil chargé ou changé : l'interface prend la langue du profil.
 * - Choix dans l'en-tête : appliqué tout de suite et enregistré dans le profil.
 */
@Injectable({providedIn: 'root'})
export class LanguagePreferenceService {
  private readonly i18n = inject(I18nService);
  private readonly workspace = inject(WorkspaceService);
  private readonly document = inject(DOCUMENT);

  private readonly profileLanguage = computed(() =>
    this.workspace.state() === 'ready' ? this.workspace.settings().language : null);

  constructor() {
    effect(() => {
      const language = this.profileLanguage();
      if (language) untracked(() => this.i18n.setLanguage(language));
    });
    effect(() => {
      const language = this.i18n.language();
      try {
        this.document.defaultView?.localStorage.setItem(LANGUAGE_CACHE_KEY, language);
      } catch {
        // stockage local refusé : seul le premier affichage en pâtit
      }
    });
  }

  /** Langue à afficher avant le chargement du profil. */
  initialLanguage(): Language {
    const view = this.document.defaultView;
    try {
      const cached = view?.localStorage.getItem(LANGUAGE_CACHE_KEY);
      if (LANGUAGES.includes(cached as Language)) return cached as Language;
    } catch {
      // stockage local indisponible
    }
    const navigator = view?.navigator;
    return detectLanguage(navigator?.languages?.length ? navigator.languages : [navigator?.language ?? '']);
  }

  /** Choix de l'utilisateur : interface traduite tout de suite, langue enregistrée dans le profil. */
  choose(language: Language): void {
    this.i18n.setLanguage(language);
    if (this.workspace.state() === 'ready') {
      this.workspace.updateSettings(settings => {
        settings.language = language;
      });
    }
  }
}
