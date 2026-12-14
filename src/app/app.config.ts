import {ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection} from '@angular/core';
import {provideRouter, TitleStrategy, withHashLocation, withInMemoryScrolling} from '@angular/router';

import {routes} from './app.routes';
import {AppTitleStrategy} from './core/a11y/app-title.strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    // Sans zone.js : l'affichage suit les signals (application conçue en signals dès le départ).
    provideZonelessChangeDetection(),
    provideRouter(routes, withHashLocation(), withInMemoryScrolling({scrollPositionRestoration: 'top'})),
    {provide: TitleStrategy, useClass: AppTitleStrategy},
  ],
};
