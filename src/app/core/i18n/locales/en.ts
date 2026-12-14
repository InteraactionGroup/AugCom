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
  'title.notFound': 'Page not found',

  'title.communication': 'Communicate',
  'title.settings': 'Settings',
  'app.nav.communication': 'Communicate',
  'app.nav.settings': 'Settings',

  // Communication screen
  'comm.loading': 'Loading the board…',
  'comm.loadError': 'The board could not be loaded.',
  'comm.loadErrorLink': 'Open the Data and backup page',
  'comm.sentence.label': 'Current sentence',
  'comm.sentence.empty': 'Touch tiles to build a sentence.',
  'comm.sentence.hint': 'Touch a word of the sentence to hear it.',
  'comm.sentence.speak': 'Speak',
  'comm.sentence.backspace': 'Delete the last word',
  'comm.sentence.clear': 'Clear the whole sentence',
  'comm.nav.label': 'Board navigation',
  'comm.nav.back': 'Previous page',
  'comm.nav.home': 'Board home page',
  'comm.board.label': 'Tiles of the {page} page',
  'comm.pageAnnounce': '{page} page',
  'comm.tile.folder': '(folder)',
  'comm.speechUnsupported': 'This browser has no speech synthesis: words are shown without being spoken.',
  'comm.muted': 'Sound off.',
  'comm.forms.title': 'Other forms of “{word}”',
  'comm.forms.close': 'Close',

  // Settings
  'settings.title': 'Settings',
  'settings.intro': 'These settings belong to the open profile. They apply immediately and are saved automatically.',
  'settings.appearance': 'Appearance',
  'settings.theme': 'Theme',
  'settings.theme.system': 'Same as device',
  'settings.theme.light': 'Light',
  'settings.theme.dark': 'Dark',
  'settings.theme.contrast': 'High contrast',
  'settings.tileContent': 'Tile content',
  'settings.tileContent.imageAndText': 'Image and text',
  'settings.tileContent.imageOnly': 'Image only',
  'settings.tileContent.textOnly': 'Text only',
  'settings.imagePosition': 'Image position',
  'settings.imagePosition.top': 'Above the text',
  'settings.imagePosition.bottom': 'Below the text',
  'settings.imagePosition.left': 'Left of the text',
  'settings.imagePosition.right': 'Right of the text',
  'settings.fontSize': 'Tile text size: {size} px',
  'settings.speech': 'Voice',
  'settings.voice': 'Speech voice',
  'settings.voice.default': 'Default voice for the language',
  'settings.volume': 'Volume: {value}%',
  'settings.rate': 'Rate: {value}',
  'settings.pitch': 'Pitch: {value}',
  'settings.testVoice': 'Try the voice',
  'settings.testSentence': 'Hello, I am the voice of AugCom.',
  'settings.selection': 'Tile selection',
  'settings.longPress': 'Long press duration: {value} ms',
  'settings.doubleClick': 'Double tap delay: {value} ms',
  'settings.selectionHint': 'Keyboard: Enter or Space selects a tile; Shift + Enter or the Menu key acts as a long press.',

  // Navigation
  'app.nav.label': 'Main navigation',
  'app.nav.data': 'Data',

  // Data and backup
  'title.data': 'Data and backup',
  'data.title': 'Data and backup',
  'data.intro': 'Everything is saved automatically on this device, in the browser. A backup file lets you keep a copy or move to another device.',
  'data.loading': 'Loading data…',
  'data.loadError': 'The data on this device could not be loaded.',
  'data.retry': 'Try again',
  'data.detail': 'Details: {detail}',
  'data.current.title': 'On this device',
  'data.current.profile': 'Open profile: {name}',
  'data.current.board': 'Open board: {name}',
  'data.current.counts': 'Boards in this profile: {boards} · profiles on this device: {profiles}',
  'data.export.title': 'Back up',
  'data.export.help': 'A full backup contains every profile with its boards, images and settings.',
  'data.export.backup': 'Download a full backup',
  'data.export.board': 'Export the open board',
  'data.export.done': 'File {name} ready.',
  'data.export.error': 'The file could not be created.',
  'data.export.backupFile': 'augcom-backup-{date}',
  'data.import.title': 'Restore or import',
  'data.import.label': 'Choose an .augcom file',
  'data.import.help': 'Nothing is replaced: the content of the file is added to what already exists.',
  'data.import.backupSummary': 'Backup of {date}: profiles: {profiles}, boards: {boards}.',
  'data.import.boardSummary': 'Board “{name}” ({pages} pages), to be added to the open profile.',
  'data.import.confirm': 'Add to this device',
  'data.import.cancel': 'Cancel',
  'data.import.done': 'Added: profiles: {profiles}, boards: {boards}.',
  'data.import.error': 'Adding failed.',
  'data.storage.title': 'Data protection',
  'data.storage.persisted': 'The browser protects AugCom data from automatic deletion.',
  'data.storage.notPersisted': 'The browser may delete AugCom data when space runs low: make regular backups.',
  'data.storage.unknown': 'This browser does not say whether data is protected: make regular backups.',
  'data.storage.persist': 'Ask for data protection',
  'data.storage.refused': 'The browser did not grant protection.',
  'data.storage.usage': 'Space used by AugCom: {used} MB.',

  // Automatic saving
  'save.idle': 'No changes in progress.',
  'save.pending': 'Changes waiting to be saved…',
  'save.saving': 'Saving…',
  'save.saved': 'All changes are saved.',
  'save.error': 'The latest changes could not be saved.',

  // Rejected files
  'file.error.read': 'The file could not be read.',
  'file.error.notJson': 'This file is not a readable AugCom file.',
  'file.error.legacy': 'This file comes from the first version of AugCom, whose files are no longer supported.',
  'file.error.notAugcom': 'This file is not an AugCom file.',
  'file.error.tooRecent': 'This file comes from a newer version of AugCom: please update the application.',
  'file.error.invalid': 'This AugCom file is damaged or incomplete.',


  // Not found
  'notFound.title': 'Page not found',
  'notFound.body': 'The requested address does not match any AugCom page.',
};
