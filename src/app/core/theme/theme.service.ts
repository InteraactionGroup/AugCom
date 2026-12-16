import {computed, DOCUMENT, effect, inject, Injectable} from '@angular/core';
import {WorkspaceService} from '../storage/workspace.service';

/**
 * Clé `localStorage` du dernier affichage : `light` ou `dark`, suivi de ` high` si le contraste
 * est renforcé. Elle sert uniquement au premier affichage (script de `index.html`, avant le
 * chargement d'IndexedDB) pour éviter un éclair de mauvais thème ; la valeur de référence
 * reste celle des réglages du profil.
 */
export const THEME_CACHE_KEY = 'augcom.theme';

/** Applique le thème du profil ouvert : attributs `data-theme` et `data-high-contrast` sur `<html>`. */
@Injectable({providedIn: 'root'})
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly workspace = inject(WorkspaceService);

  readonly dark = computed(() => this.workspace.settings().display.theme === 'dark');
  readonly available = computed(() => this.workspace.state() === 'ready');

  constructor() {
    effect(() => {
      if (this.available()) {
        this.apply(this.dark(), this.workspace.settings().display.highContrast);
      }
    });
  }

  /** Passe du blanc au noir, et inversement. */
  toggle(): void {
    if (!this.available()) return;
    this.workspace.updateSettings(settings => {
      settings.display.theme = settings.display.theme === 'dark' ? 'light' : 'dark';
    });
  }

  private apply(dark: boolean, highContrast: boolean): void {
    const root = this.document.documentElement;
    const theme = dark ? 'dark' : 'light';
    root.setAttribute('data-theme', theme);
    root.toggleAttribute('data-high-contrast', highContrast);
    try {
      this.document.defaultView?.localStorage.setItem(THEME_CACHE_KEY, highContrast ? `${theme} high` : theme);
    } catch {
      // stockage local refusé (navigation privée) : seul le premier affichage en pâtit
    }
  }
}
