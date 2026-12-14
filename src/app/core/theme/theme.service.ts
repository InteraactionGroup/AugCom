import {DOCUMENT, effect, inject, Injectable} from '@angular/core';
import {Theme} from '../model/settings.model';
import {WorkspaceService} from '../storage/workspace.service';

/**
 * Clé `localStorage` du dernier thème affiché. Elle sert uniquement au premier affichage
 * (script de `index.html`, avant le chargement d'IndexedDB) pour éviter un éclair de
 * mauvais thème ; la valeur de référence reste celle des réglages du profil.
 */
export const THEME_CACHE_KEY = 'augcom.theme';

/**
 * Applique le thème du profil ouvert : attribut `data-theme` sur `<html>` (absent pour
 * `system`, les jetons suivent alors `prefers-color-scheme` et `prefers-contrast`).
 */
@Injectable({providedIn: 'root'})
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly workspace = inject(WorkspaceService);

  constructor() {
    effect(() => {
      if (this.workspace.state() === 'ready') {
        this.apply(this.workspace.settings().display.theme);
      }
    });
  }

  private apply(theme: Theme): void {
    const root = this.document.documentElement;
    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
    try {
      this.document.defaultView?.localStorage.setItem(THEME_CACHE_KEY, theme);
    } catch {
      // stockage local refusé (navigation privée) : seul le premier affichage en pâtit
    }
  }
}
