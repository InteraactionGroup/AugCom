import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import {provideRouter, TitleStrategy, withHashLocation, withInMemoryScrolling} from '@angular/router';

import {routes} from './app.routes';
import {AppTitleStrategy} from './core/a11y/app-title.strategy';
import {I18nService} from './core/i18n/i18n.service';
import {WorkspaceService} from './core/storage/workspace.service';
import {ThemeService} from './core/theme/theme.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Sans zone.js : l'affichage suit les signals (application conçue en signals dès le départ).
    provideZonelessChangeDetection(),
    provideRouter(routes, withHashLocation(), withInMemoryScrolling({scrollPositionRestoration: 'top'})),
    {provide: TitleStrategy, useClass: AppTitleStrategy},
    // Chargement des données lancé dès le démarrage, sans le bloquer (l'état est suivi par signal).
    provideAppInitializer(() => {
      void inject(WorkspaceService).start(inject(I18nService).language());
      inject(ThemeService);
    }),
  ],
};
