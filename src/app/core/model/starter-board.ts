import {Language} from '../i18n/i18n.service';
import {Board, BOARD_SCHEMA_VERSION, defaultInteractions, defaultTileStyle, Grammar, Page, PartOfSpeech, Tile} from './board.model';
import {createId, nowIso} from './ids';
import {STARTER_WORDS} from './starter-words';

/** Bibliothèque des pictogrammes de la grille de départ (dans le paquet de pictogrammes). */
const LIBRARY = 'mulberry-symbols';

interface StarterTile {
  fr: string;
  en: string;
  /** Pictogramme, ou `null` (texte seul). */
  image: string | null;
  x: number;
  y: number;
  /** Clé de la page ouverte (dossier). */
  opens?: string;
  part?: PartOfSpeech;
  grammar?: Grammar;
  /** Pluriel d'un nom : deuxième forme de la case. */
  plural?: Record<Language, string>;
}

interface StarterPage {
  key: string;
  fr: string;
  en: string;
  tiles: StarterTile[];
}

/** Contenu de la grille d'exemple de la version 1 (`defaultsave.json`), plus le dossier « phrases ». */
const STARTER_PAGES: StarterPage[] = [
  {
    key: 'home', fr: 'Accueil', en: 'Home', tiles: [
      {fr: 'moi', en: 'me', image: 'EN-symbols/man_-_face.svg', x: 0, y: 0, part: 'pronoun', grammar: {person: 'first', number: 'singular'}},
      {fr: 'fruits', en: 'fruit', image: 'EN-symbols/fruit.svg', x: 1, y: 0, opens: 'fruits'},
      {fr: 'vous', en: 'you', image: 'EN-symbols/dinner_3_people.svg', x: 2, y: 0, part: 'pronoun', grammar: {person: 'second', number: 'plural'}},
      {fr: 'lieux', en: 'places', image: 'EN-symbols/house.svg', x: 1, y: 1, opens: 'places'},
      {fr: 'non', en: 'no', image: 'EN-symbols/mistake_no_wrong.svg', x: 2, y: 1},
      {fr: 'phrases', en: 'sentences', image: 'EN-symbols/talk_1_,_to.svg', x: 0, y: 1, opens: 'sentences'},
    ],
  },
  {
    key: 'fruits', fr: 'Fruits', en: 'Fruit', tiles: [
      {fr: 'banane', en: 'banana', image: 'EN-symbols/banana_bunch.svg', x: 0, y: 0, part: 'noun', grammar: {gender: 'feminine', number: 'singular'}, plural: {fr: 'bananes', en: 'bananas'}},
      {fr: 'pomme', en: 'apple', image: 'EN-symbols/apple.svg', x: 1, y: 0, part: 'noun', grammar: {gender: 'feminine', number: 'singular'}, plural: {fr: 'pommes', en: 'apples'}},
    ],
  },
  {
    key: 'places', fr: 'Lieux', en: 'Places', tiles: [
      {fr: 'dedans', en: 'inside', image: 'EN-symbols/inside_room.svg', x: 0, y: 0, opens: 'inside'},
      {fr: 'dehors', en: 'outside', image: 'EN-symbols/outside.svg', x: 1, y: 0, opens: 'outside'},
    ],
  },
  {
    key: 'inside', fr: 'Dedans', en: 'Inside', tiles: [
      {fr: 'salle à manger', en: 'dining room', image: 'EN-symbols/dining_table.svg', x: 0, y: 0},
      {fr: 'chambre', en: 'bedroom', image: 'EN-symbols/bunk_beds.svg', x: 0, y: 1},
    ],
  },
  {
    key: 'outside', fr: 'Dehors', en: 'Outside', tiles: [
      {fr: 'école', en: 'school', image: 'EN-symbols/school.svg', x: 0, y: 0},
      {fr: 'chez mamie', en: 'grandma\'s house', image: 'EN-symbols/grandmother.svg', x: 1, y: 0},
    ],
  },
];

/** Grille vide : une page d'accueil de 4 colonnes et 3 lignes, sans case. */
export function createEmptyBoard(profileId: string, language: Language): Board {
  const now = nowIso();
  const homePageId = createId();
  return {
    id: createId(),
    schemaVersion: BOARD_SCHEMA_VERSION,
    profileId,
    name: language === 'fr' ? 'Nouvelle grille' : 'New board',
    createdAt: now,
    updatedAt: now,
    homePageId,
    pages: [{id: homePageId, name: language === 'fr' ? 'Accueil' : 'Home', columns: 4, rows: 3, gap: 5, background: null, tiles: []}],
    metadata: {author: '', license: '', libraries: []},
  };
}

/**
 * Grille proposée à un nouveau profil : la grille d'exemple de la version 1 (pictogrammes
 * Mulberry) et une page « Phrases » pour essayer l'accord et la conjugaison, dans la langue
 * du profil, avec des identifiants neufs.
 */
export function createStarterBoard(profileId: string, language: Language): Board {
  const pageIds = new Map([...STARTER_PAGES.map(page => page.key), 'sentences'].map(key => [key, createId()]));
  const pages: Page[] = STARTER_PAGES.map(page => ({
    id: pageIds.get(page.key)!,
    name: page[language],
    columns: 5,
    rows: 2,
    gap: 5,
    background: null,
    tiles: page.tiles.map(tile => starterTile({
      ...tile,
      targetPageId: tile.opens ? pageIds.get(tile.opens)! : null,
      forms: [
        {text: tile[language], grammar: tile.grammar ?? {}},
        ...(tile.plural ? [{text: tile.plural[language], grammar: {...tile.grammar, number: 'plural' as const}}] : []),
      ],
    })),
  }));
  const words = STARTER_WORDS[language];
  pages.push({
    id: pageIds.get('sentences')!,
    name: language === 'fr' ? 'Phrases' : 'Sentences',
    columns: 5,
    rows: Math.ceil(words.length / 5),
    gap: 5,
    background: null,
    tiles: words.map((word, i) => starterTile({...word, x: i % 5, y: Math.floor(i / 5), targetPageId: null})),
  });
  const now = nowIso();
  return {
    id: createId(),
    schemaVersion: BOARD_SCHEMA_VERSION,
    profileId,
    name: language === 'fr' ? 'Grille d\'exemple' : 'Sample board',
    createdAt: now,
    updatedAt: now,
    homePageId: pageIds.get('home')!,
    pages,
    // Licence de Mulberry Symbols (Steve Lee) à confirmer lors de la constitution du paquet de pictogrammes.
    metadata: {author: 'AugCom', license: 'CC BY-SA 2.0 UK', libraries: [LIBRARY]},
  };
}

function starterTile({x, y, targetPageId, part, image, forms}: {
  x: number;
  y: number;
  targetPageId: string | null;
  part?: PartOfSpeech;
  image: string | null;
  forms: {text: string; grammar: Grammar}[];
}): Tile {
  return {
    id: createId(),
    x,
    y,
    width: 1,
    height: 1,
    targetPageId,
    partOfSpeech: part ?? 'none',
    hidden: false,
    forms: forms.map(({text, grammar}) => ({
      text,
      spokenText: null,
      image: image ? {kind: 'library', library: LIBRARY, path: image} : null,
      grammar: {...grammar},
    })),
    style: defaultTileStyle(),
    interactions: defaultInteractions(),
  };
}
