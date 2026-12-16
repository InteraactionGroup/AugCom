import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {provideRouter, TitleStrategy, withHashLocation, withInMemoryScrolling, withPreloading} from '@angular/router';

import {routes} from './app.routes';
import {AppTitleStrategy} from './core/a11y/app-title.strategy';
import {I18nService} from './core/i18n/i18n.service';
import {LanguagePreferenceService} from './core/i18n/language-preference.service';
import {IdlePreloadingStrategy} from './core/pwa/idle-preloading.strategy';
import {OfflineService} from './core/pwa/offline.service';
import {PictogramPrefetchService} from './core/pwa/pictogram-prefetch.service';
import {WorkspaceService} from './core/storage/workspace.service';
import {ThemeService} from './core/theme/theme.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Sans zone.js : l'affichage suit les signals (application conçue en signals dès le départ).
    provideZonelessChangeDetection(),
    provideRouter(routes, withHashLocation(), withInMemoryScrolling({scrollPositionRestoration: 'top', anchorScrolling: 'enabled'}), withPreloading(IdlePreloadingStrategy)),
    {provide: TitleStrategy, useClass: AppTitleStrategy},
    // Chargement des données lancé dès le démarrage, sans le bloquer (l'état est suivi par signal).
    provideAppInitializer(() => {
      // Langue connue avant le profil (dernière affichée, sinon celle du navigateur) ; c'est aussi
      // la langue du profil créé au premier lancement. Le profil chargé l'emporte ensuite.
      const i18n = inject(I18nService);
      i18n.setLanguage(inject(LanguagePreferenceService).initialLanguage());
      void inject(WorkspaceService).start(i18n.language());
      inject(ThemeService);
      // Fonctionnement hors ligne (service worker, sauf en développement) ; pictogrammes de la
      // grille ouverte mis en cache en arrière-plan.
      void inject(OfflineService).register();
      inject(PictogramPrefetchService);
    }),
  ],
};
