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
  'title.notFound': 'Page introuvable',

  'title.communication': 'Communiquer',
  'title.settings': 'Réglages',
  'app.nav.communication': 'Communiquer',
  'app.nav.settings': 'Réglages',

  // Écran de communication
  'comm.loading': 'Chargement de la grille…',
  'comm.loadError': 'La grille n\'a pas pu être chargée.',
  'comm.loadErrorLink': 'Ouvrir la page Données et sauvegarde',
  'comm.sentence.label': 'Phrase en cours',
  'comm.sentence.empty': 'Touchez des cases pour composer une phrase.',
  'comm.sentence.hint': 'Touchez un mot de la phrase pour l\'entendre.',
  'comm.sentence.speak': 'Lire',
  'comm.sentence.backspace': 'Effacer le dernier mot',
  'comm.sentence.clear': 'Effacer toute la phrase',
  'comm.nav.label': 'Navigation dans la grille',
  'comm.nav.back': 'Page précédente',
  'comm.nav.home': 'Page d\'accueil de la grille',
  'comm.board.label': 'Cases de la page {page}',
  'comm.pageAnnounce': 'Page {page}',
  'comm.tile.folder': '(dossier)',
  'comm.speechUnsupported': 'Ce navigateur ne propose pas de synthèse vocale : les mots s\'affichent sans être lus.',
  'comm.muted': 'Son coupé.',
  'comm.forms.title': 'Autres formes de « {word} »',
  'comm.forms.close': 'Fermer',

  // Réglages
  'settings.title': 'Réglages',
  'settings.intro': 'Ces réglages concernent le profil ouvert. Ils s\'appliquent tout de suite et sont enregistrés automatiquement.',
  'settings.appearance': 'Apparence',
  'settings.theme': 'Thème',
  'settings.theme.system': 'Comme l\'appareil',
  'settings.theme.light': 'Clair',
  'settings.theme.dark': 'Sombre',
  'settings.theme.contrast': 'Contraste renforcé',
  'settings.tileContent': 'Contenu des cases',
  'settings.tileContent.imageAndText': 'Image et texte',
  'settings.tileContent.imageOnly': 'Image seule',
  'settings.tileContent.textOnly': 'Texte seul',
  'settings.imagePosition': 'Position de l\'image',
  'settings.imagePosition.top': 'Au-dessus du texte',
  'settings.imagePosition.bottom': 'Sous le texte',
  'settings.imagePosition.left': 'À gauche du texte',
  'settings.imagePosition.right': 'À droite du texte',
  'settings.fontSize': 'Taille du texte des cases : {size} px',
  'settings.speech': 'Voix',
  'settings.voice': 'Voix de la synthèse',
  'settings.voice.default': 'Voix par défaut de la langue',
  'settings.volume': 'Volume : {value} %',
  'settings.rate': 'Débit : {value}',
  'settings.pitch': 'Hauteur : {value}',
  'settings.testVoice': 'Essayer la voix',
  'settings.testSentence': 'Bonjour, je suis la voix d\'AugCom.',
  'settings.selection': 'Sélection des cases',
  'settings.longPress': 'Durée de l\'appui long : {value} ms',
  'settings.doubleClick': 'Délai du double appui : {value} ms',
  'settings.selectionHint': 'Au clavier : Entrée ou Espace sélectionne une case ; Maj + Entrée ou la touche Menu équivaut à l\'appui long.',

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


  // Page introuvable
  'notFound.title': 'Page introuvable',
  'notFound.body': 'L\'adresse demandée ne correspond à aucune page d\'AugCom.',
} as const;

/** Clé d'un texte de l'interface. */
export type TranslationKey = keyof typeof FR;
