import {TranslationKey} from '../../core/i18n/i18n.service';

/** Une ligne de tableau : touche ou geste, et son effet. */
export interface HelpShortcut {
  keys: TranslationKey;
  action: TranslationKey;
}

/** Section du guide : titre, paragraphes, puis éventuellement une liste ou un tableau. */
export interface HelpSection {
  /** Ancre de la section (`#/aide#<id>`). */
  id: string;
  title: TranslationKey;
  paragraphs: TranslationKey[];
  list?: TranslationKey[];
  shortcuts?: {caption: TranslationKey; rows: HelpShortcut[]};
  /** Lien vers une page de l'application, affiché après le texte. */
  link?: {route: string; label: TranslationKey};
}

export interface GlossaryEntry {
  term: TranslationKey;
  definition: TranslationKey;
}

/** Guide de l'utilisateur, dans l'ordre d'affichage. */
export const HELP_SECTIONS: HelpSection[] = [
  {
    id: 'premiers-pas',
    title: 'help.start.title',
    paragraphs: ['help.start.p1', 'help.start.p2', 'help.start.p3'],
  },
  {
    id: 'communiquer',
    title: 'help.communicate.title',
    paragraphs: ['help.communicate.p1', 'help.communicate.p2'],
    list: ['help.communicate.speak', 'help.communicate.backspace', 'help.communicate.clear', 'help.communicate.word',
      'help.communicate.back', 'help.communicate.home'],
    link: {route: '/', label: 'help.communicate.link'},
  },
  {
    id: 'autres-formes',
    title: 'help.forms.title',
    paragraphs: ['help.forms.p1', 'help.forms.p3', 'help.forms.p4', 'help.forms.p2'],
    shortcuts: {
      caption: 'help.gestures.caption',
      rows: [
        {keys: 'help.gestures.tap', action: 'help.gestures.tapAction'},
        {keys: 'help.gestures.long', action: 'help.gestures.longAction'},
        {keys: 'help.gestures.double', action: 'help.gestures.doubleAction'},
      ],
    },
  },
  {
    id: 'modifier',
    title: 'help.edit.title',
    paragraphs: ['help.edit.p1', 'help.edit.p2'],
    list: ['help.edit.add', 'help.edit.modify', 'help.edit.forms', 'help.edit.actions', 'help.edit.colors', 'help.edit.move', 'help.edit.delete', 'help.edit.multiple', 'help.edit.page',
      'help.edit.undo'],
    link: {route: '/edition', label: 'help.edit.link'},
  },
  {
    id: 'grilles',
    title: 'help.boards.title',
    paragraphs: ['help.boards.p1'],
    list: ['help.boards.new', 'help.boards.duplicate', 'help.boards.export', 'help.boards.spreadsheet', 'help.boards.print', 'help.boards.delete'],
    link: {route: '/grilles', label: 'help.boards.link'},
  },
  {
    id: 'profils',
    title: 'help.profiles.title',
    paragraphs: ['help.profiles.p1', 'help.profiles.p2'],
    list: ['help.profiles.new', 'help.profiles.edit', 'help.profiles.export', 'help.profiles.delete'],
    link: {route: '/profils', label: 'help.profiles.link'},
  },
  {
    id: 'clavier',
    title: 'help.keyboard.title',
    paragraphs: ['help.keyboard.p1'],
    shortcuts: {
      caption: 'help.keyboard.caption',
      rows: [
        {keys: 'help.keyboard.tab', action: 'help.keyboard.tabAction'},
        {keys: 'help.keyboard.arrows', action: 'help.keyboard.arrowsAction'},
        {keys: 'help.keyboard.homeEnd', action: 'help.keyboard.homeEndAction'},
        {keys: 'help.keyboard.enter', action: 'help.keyboard.enterAction'},
        {keys: 'help.keyboard.shiftEnter', action: 'help.keyboard.shiftEnterAction'},
        {keys: 'help.keyboard.escape', action: 'help.keyboard.escapeAction'},
      ],
    },
  },
  {
    id: 'reglages',
    title: 'help.settings.title',
    paragraphs: ['help.settings.p1'],
    list: ['help.settings.appearance', 'help.settings.speech', 'help.settings.selection', 'help.settings.editing',
      'help.settings.language'],
    link: {route: '/reglages', label: 'help.settings.link'},
  },
  {
    id: 'sauvegarde',
    title: 'help.backup.title',
    paragraphs: ['help.backup.p1', 'help.backup.p2', 'help.backup.p3', 'help.backup.snap', 'help.backup.lifeCompanion'],
    link: {route: '/donnees', label: 'help.backup.link'},
  },
  {
    id: 'hors-ligne',
    title: 'help.offline.title',
    paragraphs: ['help.offline.p1', 'help.offline.p2'],
  },
  {
    id: 'pictogrammes',
    title: 'help.pictograms.title',
    paragraphs: ['help.pictograms.p1', 'help.pictograms.p2'],
    link: {route: '/a-propos', label: 'help.pictograms.link'},
  },
  {
    id: 'accessibilite',
    title: 'help.a11y.title',
    paragraphs: ['help.a11y.p1', 'help.a11y.p2', 'help.a11y.p3'],
  },
  {
    id: 'problemes',
    title: 'help.faq.title',
    paragraphs: [],
    list: ['help.faq.sound', 'help.faq.images', 'help.faq.data', 'help.faq.update'],
  },
];

/** Lexique, dans l'ordre alphabétique du français. */
export const GLOSSARY: GlossaryEntry[] = [
  {term: 'help.glossary.longPress', definition: 'help.glossary.longPressDef'},
  {term: 'help.glossary.sentenceBar', definition: 'help.glossary.sentenceBarDef'},
  {term: 'help.glossary.caa', definition: 'help.glossary.caaDef'},
  {term: 'help.glossary.tile', definition: 'help.glossary.tileDef'},
  {term: 'help.glossary.folder', definition: 'help.glossary.folderDef'},
  {term: 'help.glossary.forms', definition: 'help.glossary.formsDef'},
  {term: 'help.glossary.board', definition: 'help.glossary.boardDef'},
  {term: 'help.glossary.page', definition: 'help.glossary.pageDef'},
  {term: 'help.glossary.pack', definition: 'help.glossary.packDef'},
  {term: 'help.glossary.pictogram', definition: 'help.glossary.pictogramDef'},
  {term: 'help.glossary.profile', definition: 'help.glossary.profileDef'},
  {term: 'help.glossary.backupFile', definition: 'help.glossary.backupFileDef'},
  {term: 'help.glossary.speech', definition: 'help.glossary.speechDef'},
];
