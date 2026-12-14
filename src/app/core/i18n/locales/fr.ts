/**
 * Textes de l'interface en français (langue par défaut et de référence).
 *
 * Clés plates, regroupées par zone de l'application. Toute clé ajoutée ici doit l'être
 * aussi dans `en.ts` (le compilateur le vérifie). Les paramètres s'écrivent `{nom}`.
 */
export const FR = {
  // Commun
  'common.app': 'AugCom',
  'common.backHome': 'Retour à l\'accueil',

  // Langues (chaque nom est écrit dans sa propre langue)
  'language.fr': 'Français',
  'language.en': 'English',

  // Structure
  'app.skipLink': 'Aller au contenu principal',
  'app.homeLink': 'AugCom — accueil',
  'app.language.label': 'Langue de l\'interface',
  'app.footer.privacy': 'Vos données restent sur cet appareil.',
  'app.footer.source': 'Code source sur GitHub',

  // Titres des pages (onglet du navigateur)
  'title.home': 'Accueil',
  'title.notFound': 'Page introuvable',

  // Accueil
  'home.title': 'AugCom',
  'home.lead': 'Application libre de communication alternative et améliorée.',
  'home.building': 'AugCom 2.0 est en cours de reconstruction : les fonctions de la version précédente arrivent une par une.',

  // Page introuvable
  'notFound.title': 'Page introuvable',
  'notFound.body': 'L\'adresse demandée ne correspond à aucune page d\'AugCom.',
} as const;

/** Clé d'un texte de l'interface. */
export type TranslationKey = keyof typeof FR;
