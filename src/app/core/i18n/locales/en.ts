import {TranslationKey} from './fr';

/**
 * Textes de l'interface en anglais. Doit contenir exactement les clés de `fr.ts`.
 */
export const EN: Record<TranslationKey, string> = {
  // Common
  'common.app': 'AugCom',
  'common.backHome': 'Back to home',

  // Languages (each name is written in its own language)
  'language.fr': 'Français',
  'language.en': 'English',

  // Layout
  'app.skipLink': 'Skip to main content',
  'app.homeLink': 'AugCom — home',
  'app.language.label': 'Interface language',
  'app.footer.privacy': 'Your data stays on this device.',
  'app.footer.source': 'Source code on GitHub',

  // Page titles (browser tab)
  'title.home': 'Home',
  'title.notFound': 'Page not found',

  // Home
  'home.title': 'AugCom',
  'home.lead': 'Free augmentative and alternative communication application.',
  'home.building': 'AugCom 2.0 is being rebuilt: the features of the previous version are coming back one by one.',

  // Not found
  'notFound.title': 'Page not found',
  'notFound.body': 'The requested address does not match any AugCom page.',
};
