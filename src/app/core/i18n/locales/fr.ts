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

  // Navigation
  'app.nav.label': 'Navigation principale',
  'app.nav.data': 'Données',

  // Données et sauvegarde
  'title.data': 'Données et sauvegarde',
  'data.title': 'Données et sauvegarde',
  'data.intro': 'Tout est enregistré automatiquement sur cet appareil, dans le navigateur. Un fichier de sauvegarde permet de garder une copie ou de passer à un autre appareil.',
  'data.loading': 'Chargement des données…',
  'data.loadError': 'Les données de cet appareil n\'ont pas pu être chargées.',
  'data.retry': 'Réessayer',
  'data.detail': 'Détail : {detail}',
  'data.current.title': 'Sur cet appareil',
  'data.current.profile': 'Profil ouvert : {name}',
  'data.current.board': 'Grille ouverte : {name}',
  'data.current.counts': 'Grilles de ce profil : {boards} · profils sur l\'appareil : {profiles}',
  'data.export.title': 'Sauvegarder',
  'data.export.help': 'La sauvegarde complète contient tous les profils, leurs grilles, leurs images et leurs réglages.',
  'data.export.backup': 'Télécharger une sauvegarde complète',
  'data.export.board': 'Exporter la grille ouverte',
  'data.export.done': 'Fichier {name} prêt.',
  'data.export.error': 'Le fichier n\'a pas pu être créé.',
  'data.export.backupFile': 'augcom-sauvegarde-{date}',
  'data.import.title': 'Restaurer ou importer',
  'data.import.label': 'Choisir un fichier .augcom',
  'data.import.help': 'Rien n\'est remplacé : le contenu du fichier s\'ajoute à ce qui existe déjà.',
  'data.import.backupSummary': 'Sauvegarde du {date} : profils : {profiles}, grilles : {boards}.',
  'data.import.boardSummary': 'Grille « {name} » ({pages} pages), à ajouter au profil ouvert.',
  'data.import.confirm': 'Ajouter à cet appareil',
  'data.import.cancel': 'Annuler',
  'data.import.done': 'Ajouté : profils : {profiles}, grilles : {boards}.',
  'data.import.error': 'L\'ajout a échoué.',
  'data.storage.title': 'Protection des données',
  'data.storage.persisted': 'Le navigateur protège les données d\'AugCom contre l\'effacement automatique.',
  'data.storage.notPersisted': 'Le navigateur peut effacer les données d\'AugCom s\'il manque de place : faites des sauvegardes régulières.',
  'data.storage.unknown': 'Ce navigateur n\'indique pas si les données sont protégées : faites des sauvegardes régulières.',
  'data.storage.persist': 'Demander la protection des données',
  'data.storage.refused': 'Le navigateur n\'a pas accordé la protection.',
  'data.storage.usage': 'Espace utilisé par AugCom : {used} Mo.',

  // Sauvegarde automatique
  'save.idle': 'Aucune modification en cours.',
  'save.pending': 'Modifications en attente d\'enregistrement…',
  'save.saving': 'Enregistrement…',
  'save.saved': 'Toutes les modifications sont enregistrées.',
  'save.error': 'Les dernières modifications n\'ont pas pu être enregistrées.',

  // Fichiers refusés
  'file.error.read': 'Le fichier n\'a pas pu être lu.',
  'file.error.notJson': 'Ce fichier n\'est pas un fichier AugCom lisible.',
  'file.error.legacy': 'Ce fichier vient de la première version d\'AugCom, dont les fichiers ne sont plus pris en charge.',
  'file.error.notAugcom': 'Ce fichier n\'est pas un fichier AugCom.',
  'file.error.tooRecent': 'Ce fichier vient d\'une version plus récente d\'AugCom : mettez l\'application à jour.',
  'file.error.invalid': 'Ce fichier AugCom est abîmé ou incomplet.',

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
