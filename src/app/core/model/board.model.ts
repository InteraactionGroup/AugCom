/**
 * Modèle d'une grille de communication (AugCom 2.0).
 *
 * Une grille appartient à un profil. Elle contient des pages ; chaque page dispose ses
 * cases sur un quadrillage (colonnes × lignes). Une case porte une ou plusieurs formes
 * d'un mot (texte affiché, texte prononcé, image, informations grammaticales) et des
 * interactions (clic, appui long, double clic) qui déclenchent des actions.
 *
 * Toutes les données sont sérialisables en JSON (pas de `Date`, pas de `Blob`) : les
 * images personnelles sont des médias enregistrés à part et référencés par leur id.
 */

/** Version du schéma d'une grille, enregistrée dans chaque grille et dans les fichiers `.augcom`. */
export const BOARD_SCHEMA_VERSION = 2;

/** Nature grammaticale d'une case : elle règle l'accord et la conjugaison des cases suivantes. */
export const PARTS_OF_SPEECH = [
  'none', 'noun', 'properNoun', 'verb', 'adjective', 'adverb', 'pronoun', 'article',
  'determiner', 'preposition', 'conjunction', 'interjection', 'number', 'phrase',
] as const;
export type PartOfSpeech = typeof PARTS_OF_SPEECH[number];

export const PERSONS = ['first', 'second', 'third'] as const;
export const NUMBERS = ['singular', 'plural'] as const;
export const GENDERS = ['masculine', 'feminine', 'neuter'] as const;

/** Temps et modes proposés dans l'éditeur ; `Grammar.tense` accepte aussi d'autres valeurs (imports). */
export const TENSES = [
  'infinitive', 'present', 'imperfect', 'past', 'future', 'conditional', 'subjunctive', 'imperative', 'participle',
] as const;

/** Informations grammaticales d'une forme (toutes facultatives). */
export interface Grammar {
  person?: typeof PERSONS[number];
  number?: typeof NUMBERS[number];
  gender?: typeof GENDERS[number];
  /** Temps ou mode libre (`present`, `past`, `future`, `infinitive`…), tel que donné par la source. */
  tense?: string;
}

/** Image d'une forme : pictogramme d'une bibliothèque (paquet à télécharger) ou média personnel. */
export type ImageRef =
  | {kind: 'library'; library: string; path: string}
  | {kind: 'media'; mediaId: string};

/** Une forme d'un mot (ex. « mange », « mangeons »). */
export interface WordForm {
  /** Texte affiché sur la case. */
  text: string;
  /** Texte prononcé ; `null` = le texte affiché. */
  spokenText: string | null;
  image: ImageRef | null;
  grammar: Grammar;
}

/** Façons de sélectionner une case. */
export const INTERACTIONS = ['click', 'longPress', 'doubleClick'] as const;
export type InteractionKind = typeof INTERACTIONS[number];

/**
 * Actions déclenchées par une interaction, dans l'ordre :
 * - `display` : ajoute la case à la barre de phrase ;
 * - `speak` : prononce la case ;
 * - `showForms` : affiche les autres formes du mot ;
 * - `back`, `home` : page précédente, page d'accueil de la grille ;
 * - `volumeUp`, `volumeDown`, `mute` : volume de la synthèse vocale.
 * L'ouverture d'un dossier ne figure pas ici : elle découle de `Tile.targetPageId`.
 */
export const TILE_ACTIONS = ['display', 'speak', 'showForms', 'back', 'home', 'volumeUp', 'volumeDown', 'mute'] as const;
export type TileAction = typeof TILE_ACTIONS[number];

export type Interactions = Record<InteractionKind, TileAction[]>;

/** Couleurs propres à une case ; `null` = valeur par défaut des réglages du profil. */
export interface TileStyle {
  background: string | null;
  border: string | null;
  text: string | null;
}

/** Une case d'une page. */
export interface Tile {
  id: string;
  /** Colonne et ligne de l'angle haut gauche (à partir de 0). */
  x: number;
  y: number;
  /** Nombre de colonnes et de lignes occupées (au moins 1). */
  width: number;
  height: number;
  /** Page ouverte par la case (dossier), ou `null`. */
  targetPageId: string | null;
  partOfSpeech: PartOfSpeech;
  /** Case masquée en mode utilisation (visible seulement en édition). */
  hidden: boolean;
  /** Formes du mot ; la première est la forme par défaut. Au moins une. */
  forms: WordForm[];
  style: TileStyle;
  interactions: Interactions;
}

/** Une page de la grille. */
export interface Page {
  id: string;
  name: string;
  columns: number;
  rows: number;
  /** Espace entre les cases, en pixels. */
  gap: number;
  /** Couleur de fond, ou `null` pour celle de l'application. */
  background: string | null;
  tiles: Tile[];
}

/** Informations sur la grille (auteur, licence…). */
export interface BoardMetadata {
  author: string;
  license: string;
  /** Bibliothèques de pictogrammes utilisées (pour les mentions de licence). */
  libraries: string[];
}

/** Une grille de communication. */
export interface Board {
  id: string;
  schemaVersion: number;
  profileId: string;
  name: string;
  /** Dates ISO 8601. */
  createdAt: string;
  updatedAt: string;
  /** Page affichée à l'ouverture de la grille ; elle figure dans `pages`. */
  homePageId: string;
  pages: Page[];
  metadata: BoardMetadata;
}

/** Interactions par défaut d'une nouvelle case : un clic l'affiche et la prononce. */
export function defaultInteractions(): Interactions {
  return {click: ['display', 'speak'], longPress: ['showForms'], doubleClick: []};
}

/**
 * Actions d'une case qui devient un dossier, ou cesse de l'être : par défaut, toucher un dossier
 * ouvre sa page sans ajouter de mot à la phrase. Des actions choisies à la main sont gardées.
 */
export function interactionsFor(folder: boolean, interactions: Interactions): Interactions {
  const word = defaultInteractions().click;
  const untouched = folder ? interactions.click.join() === word.join() : interactions.click.length === 0;
  return untouched ? {...interactions, click: folder ? [] : word} : interactions;
}

/** Style par défaut d'une nouvelle case : tout suit les réglages du profil. */
export function defaultTileStyle(): TileStyle {
  return {background: null, border: null, text: null};
}
