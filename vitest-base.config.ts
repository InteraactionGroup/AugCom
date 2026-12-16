import {defineConfig} from 'vitest/config';
import {playwright} from '@vitest/browser-playwright';

/**
 * Configuration complémentaire de Vitest pour `ng test` (lue et fusionnée par Angular).
 *
 * Les tests s'exécutent dans un vrai navigateur (IndexedDB, synthèse vocale, mise en page
 * réelles), piloté par Playwright : le Google Chrome installé sur la machine, ou le navigateur
 * Chromium indiqué par `CHROME_BIN` (Edge par exemple). Aucun navigateur n'est téléchargé.
 */
export default defineConfig({
  test: {
    // Chaque espion `vi.spyOn` est retiré à la fin de son test : tous les fichiers de test
    // partagent la même page, un espion sur `console` ou `document` déborderait sinon.
    restoreMocks: true,
    browser: {
      enabled: true,
      headless: true,
      provider: playwright({
        launchOptions: process.env['CHROME_BIN']
          ? {executablePath: process.env['CHROME_BIN']}
          : {channel: 'chrome'},
        // Suit le thème du système (`prefers-color-scheme`).
        contextOptions: {colorScheme: null},
      }),
      instances: [{browser: 'chromium'}],
      viewport: {width: 1024, height: 768},
      // Pas de capture d'écran des échecs dans les dossiers sources (__screenshots__).
      screenshotFailures: false,
    },
  },
});
