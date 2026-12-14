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

  // Home
  'home.title': 'AugCom',
  'home.lead': 'Free augmentative and alternative communication application.',
  'home.building': 'AugCom 2.0 is being rebuilt: the features of the previous version are coming back one by one.',

  // Not found
  'notFound.title': 'Page not found',
  'notFound.body': 'The requested address does not match any AugCom page.',
};
