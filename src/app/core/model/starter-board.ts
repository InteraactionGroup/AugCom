import {Language} from '../i18n/i18n.service';
import {Board, BOARD_SCHEMA_VERSION, defaultInteractions, defaultTileStyle, Page, Tile} from './board.model';
import {createId, nowIso} from './ids';

/** Bibliothèque des pictogrammes de la grille de départ (dans le paquet de pictogrammes). */
const LIBRARY = 'mulberry-symbols';

interface StarterTile {
  fr: string;
  en: string;
  image: string;
  x: number;
  y: number;
  /** Clé de la page ouverte (dossier). */
  opens?: string;
}

interface StarterPage {
  key: string;
  fr: string;
  en: string;
  tiles: StarterTile[];
}

/** Contenu de la grille d'exemple de la version 1 (`defaultsave.json`), repris tel quel. */
const STARTER_PAGES: StarterPage[] = [
  {
    key: 'home', fr: 'Accueil', en: 'Home', tiles: [
      {fr: 'moi', en: 'me', image: 'EN-symbols/man_-_face.svg', x: 0, y: 0},
      {fr: 'fruits', en: 'fruit', image: 'EN-symbols/fruit.svg', x: 1, y: 0, opens: 'fruits'},
      {fr: 'vous', en: 'you', image: 'EN-symbols/dinner_3_people.svg', x: 2, y: 0},
      {fr: 'lieux', en: 'places', image: 'EN-symbols/house.svg', x: 1, y: 1, opens: 'places'},
      {fr: 'non', en: 'no', image: 'EN-symbols/mistake_no_wrong.svg', x: 2, y: 1},
    ],
  },
  {
    key: 'fruits', fr: 'Fruits', en: 'Fruit', tiles: [
      {fr: 'banane', en: 'banana', image: 'EN-symbols/banana_bunch.svg', x: 0, y: 0},
      {fr: 'pomme', en: 'apple', image: 'EN-symbols/apple.svg', x: 1, y: 0},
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
 * Grille proposée à un nouveau profil : la grille d'exemple de la version 1 (5 pages,
 * 13 cases, pictogrammes Mulberry), dans la langue du profil, avec des identifiants neufs.
 */
export function createStarterBoard(profileId: string, language: Language): Board {
  const pageIds = new Map(STARTER_PAGES.map(page => [page.key, createId()]));
  const pages: Page[] = STARTER_PAGES.map(page => ({
    id: pageIds.get(page.key)!,
    name: page[language],
    columns: 5,
    rows: 2,
    gap: 5,
    background: null,
    tiles: page.tiles.map((tile): Tile => ({
      id: createId(),
      x: tile.x,
      y: tile.y,
      width: 1,
      height: 1,
      targetPageId: tile.opens ? pageIds.get(tile.opens)! : null,
      partOfSpeech: 'none',
      hidden: false,
      forms: [{
        text: tile[language],
        spokenText: null,
        image: {kind: 'library', library: LIBRARY, path: tile.image},
        grammar: {},
      }],
      style: defaultTileStyle(),
      interactions: defaultInteractions(),
    })),
  }));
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
