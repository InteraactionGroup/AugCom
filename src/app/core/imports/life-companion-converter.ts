import {gridSize} from '../generator/word-list';
import {TranslatableError} from '../i18n/translatable-error';
import {canPlace, createTile, freeCells} from '../model/board-editing';
import {PAGE_LIMITS} from '../model/board-validation';
import {Board, BOARD_SCHEMA_VERSION, Page, Tile, TileAction, TileStyle} from '../model/board.model';
import {createId, nowIso} from '../model/ids';
import {contrastRatio} from '../../shared/color';

/** Documents XML d'une configuration LifeCompanion. */
export interface LifeCompanionSource {
  configuration: Document;
  /** Liste de touches (vocabulaire rangé en arbre), absente de certaines configurations. */
  keyList: Document | null;
  description: Document | null;
}

/** Image à trouver pour une case. */
export interface LifeCompanionImage {
  /** Empreinte de l'image : nom du fichier dans l'archive et dans les bibliothèques. */
  id: string;
  /** Case d'origine : l'archive peut contenir une version retouchée pour elle (`<id>_<case>`). */
  ownerId: string;
  name: string;
  /** Mots pour chercher un pictogramme si l'image n'est nulle part. */
  words: string[];
  /** Fond à peindre sous une image recolorée en clair, invisible sinon sur le fond blanc des pictogrammes. */
  backdrop: string | null;
}

export interface LifeCompanionLosses {
  /** Pages sans équivalent (jeux, minuteurs, dessin, réglages…). */
  pages: number;
  /** Cases sans équivalent sur les pages reprises. */
  tiles: number;
}

export interface LifeCompanionConversion {
  board: Board;
  /** Images à trouver, par identifiant de case. */
  wantedImages: Map<string, LifeCompanionImage>;
  /** Langue de la voix choisie (`fr`, `en`…), ou `null`. */
  language: string | null;
  losses: LifeCompanionLosses;
}

export interface LifeCompanionOptions {
  profileId: string;
  fallbackName: string;
  /** Textes des cases ajoutées : suite d'une liste, page qui remplace les barres latérales. */
  nextLabel: string;
  menuLabel: string;
}

/**
 * Le format n'est pas documenté : noms relevés dans un fichier de LifeCompanion 1.7. Les noms
 * longs sont ceux des versions plus anciennes, d'après l'import d'AugCom 1.
 */
const COMPONENT = ['Cmp', 'Component'];
const KEY = ['GPKC', 'GridPartKeyComponent'];
const GRID = ['GridPartGridComponent'];
const STACK = ['StackComponent', 'GridPartStackComponent'];
const LIST_OPTION = 'KeyListNodeKeyOption';
const FOLDER = ['KLN', 'KeyListNode'];
const FOLDER_LINK = 'KeyListLinkLeaf';

/** Actions que la barre de phrase d'AugCom propose déjà : rien n'est perdu sans ces cases. */
const SENTENCE_BAR_ACTIONS = new Set([
  'SpeakAllTextAction', 'DeleteLastCharAction', 'DeleteLastWordAction', 'DeleteAllTextAction', 'DeleteLastWordPredictionAction',
]);

/** Page AugCom en construction. */
interface Screen {
  page: Page;
  gridId: string;
  /** Sans liste de touches : les lignes et colonnes vides peuvent être retirées. */
  fixed: boolean;
}

/** Contenu affiché par une grille : un dossier de la liste de touches et son découpage en écrans. */
interface Context {
  gridId: string;
  node: Element | null;
  screens: string[];
  index: number;
}

/** Effet d'une case ; `null` s'il n'existe pas dans AugCom, `covered` si AugCom l'offre ailleurs. */
type Behaviour = {click: TileAction[]; target: string | null; spoken: string | null} | 'covered' | null;

/**
 * Convertit une configuration LifeCompanion en grille AugCom.
 * - Chaque grille atteinte depuis l'accueil ou les barres latérales devient une page.
 * - Une grille qui affiche la liste de touches sert de modèle : une page par dossier de la
 *   liste, et des pages « suite » si ses mots n'y tiennent pas.
 * - Les barres latérales (menus) sont réunies dans une page, ouverte par une case ajoutée.
 * - Les pages qui n'ont ni mot ni chemin vers des mots (jeux, minuteurs…) sont écartées.
 */
export function convertLifeCompanion(source: LifeCompanionSource, options: LifeCompanionOptions): LifeCompanionConversion {
  return new LifeCompanionConverter(source, options).convert();
}

class LifeCompanionConverter {
  private readonly grids = new Map<string, Element>();
  /** Grilles de chaque pile, dans l'ordre (page suivante, page précédente). */
  private readonly stacks = new Map<string, string[]>();
  private readonly nodes = new Map<string, Element>();
  /** Écrans de chaque contenu, par grille et dossier. */
  private readonly screenIds = new Map<string, string[]>();
  private readonly queue: {gridId: string; node: Element | null; screens: string[]}[] = [];
  private readonly screens: Screen[] = [];
  private readonly wantedImages = new Map<string, LifeCompanionImage>();
  /** Case d'origine de chaque case : une touche répétée sur plusieurs pages ne compte qu'une fois. */
  private readonly origins = new Map<string, string>();
  private readonly lost = new Map<string, Set<string>>();
  private homePageId = '';

  constructor(private readonly source: LifeCompanionSource, private readonly options: LifeCompanionOptions) {}

  convert(): LifeCompanionConversion {
    const root = this.source.configuration.documentElement;
    const components = [...root.querySelectorAll(COMPONENT.join(','))];
    for (const grid of components.filter(item => is(item, GRID))) this.grids.set(id(grid), grid);
    for (const stack of components.filter(item => is(item, STACK))) {
      this.stacks.set(id(stack), [...stack.querySelectorAll(COMPONENT.join(','))]
        .filter(item => is(item, GRID) && item.parentElement?.closest(COMPONENT.join(',')) === stack).map(id));
    }
    for (const node of this.source.keyList?.querySelectorAll('KeyListNode') ?? []) this.nodes.set(id(node), node);

    const homeGrid = this.homeGrid(root);
    if (!homeGrid) throw new TranslatableError('lifeCompanion.error.empty');
    this.homePageId = this.open(homeGrid, null);
    const menu = this.createMenu(homeGrid);
    for (let next = this.queue.shift(); next; next = this.queue.shift()) this.convertGrid(next);
    const kept = this.keepUseful(menu);
    for (const {page, fixed} of kept) {
      if (fixed) removeEmptyTracks(page);
    }
    const pages = kept.map(screen => screen.page);
    if (!pages.some(page => page.tiles.length)) throw new TranslatableError('lifeCompanion.error.empty');
    if (menu && pages.includes(menu.page)) this.linkMenu(pages, menu.page);

    const keptGrids = new Set(kept.map(screen => screen.gridId));
    const visited = new Set(this.screens.map(screen => screen.gridId));
    const about = this.source.description?.documentElement;
    const now = nowIso();
    return {
      board: {
        id: createId(), schemaVersion: BOARD_SCHEMA_VERSION, profileId: this.options.profileId,
        name: attribute(about, 'configurationName') || this.options.fallbackName,
        createdAt: now, updatedAt: now, homePageId: this.homePageId, pages,
        metadata: {author: attribute(about, 'configurationAuthor'), license: '', libraries: []},
      },
      wantedImages: this.wantedImages,
      language: /^[a-z]{2}(?=[_-]|$)/i.exec(attribute(root.querySelector('VoiceParameter'), 'voiceLanguage'))?.[0].toLowerCase() ?? null,
      losses: {
        pages: [...visited].filter(gridId => !keptGrids.has(gridId)).length,
        tiles: [...keptGrids].reduce((sum, gridId) => sum + (this.lost.get(gridId)?.size ?? 0), 0),
      },
    };
  }

  /** Grille affichée à l'ouverture. */
  private homeGrid(root: Element): string | null {
    const displayed = [...root.querySelectorAll(COMPONENT.join(','))].filter(item => is(item, STACK)).map(item => attribute(item, 'displayed'));
    return [attribute(root, 'firstSelectionPartId'), ...displayed, ...this.grids.keys()].find(gridId => this.grids.has(gridId)) ?? null;
  }

  // --- Pages ---------------------------------------------------------------------------

  /** Page qui montre une grille (et un dossier de la liste de touches) ; sa conversion est mise en attente. */
  private open(gridId: string, wanted: Element | null): string {
    const cells = this.listCells(gridId);
    const node = cells.length ? wanted ?? this.defaultNode(gridId) : null;
    const key = `${gridId}|${node ? id(node) : ''}`;
    let screens = this.screenIds.get(key);
    if (!screens) {
      const count = node ? Math.max(1, Math.ceil(children(node).length / cells.length)) : 1;
      screens = Array.from({length: count}, () => createId());
      this.screenIds.set(key, screens);
      this.queue.push({gridId, node, screens});
    }
    return screens[0];
  }

  private convertGrid({gridId, node, screens}: {gridId: string; node: Element | null; screens: string[]}): void {
    const component = this.grids.get(gridId)!;
    const grid = child(component, 'Grid');
    const name = (node && text(node, 'text')) || text(component, 'userName');
    const cells = this.listCells(gridId);
    screens.forEach((pageId, index) => {
      const page: Page = {
        id: pageId, name: index ? `${name} (${index + 1})` : name,
        columns: clamp(attribute(grid, 'column'), PAGE_LIMITS.maxColumns),
        // Une ligne reste disponible pour les cases ajoutées.
        rows: clamp(attribute(grid, 'row'), PAGE_LIMITS.maxRows - 1),
        gap: 5, background: null, tiles: [],
      };
      const context: Context = {gridId, node, screens, index};
      const words = node ? children(node).slice(index * cells.length, (index + 1) * cells.length) : [];
      for (const item of this.items(component)) {
        const cell = cells.indexOf(item);
        const tile = cell < 0 ? this.convertItem(item, context) : words[cell] ? this.convertWord(words[cell], item, context) : null;
        if (tile) this.place(page, tile, item, gridId);
      }
      if (index < screens.length - 1 && !page.tiles.some(tile => tile.targetPageId === screens[index + 1])) {
        this.addLink(page, freeCells(page).at(-1), this.options.nextLabel, screens[index + 1]);
      }
      this.screens.push({page, gridId, fixed: !node});
    });
  }

  /**
   * Les barres latérales de LifeCompanion restent affichées à côté des pages ; ici, leurs
   * cases sont réunies sur une seule page.
   */
  private createMenu(homeGrid: string): Screen | null {
    const main = [...this.stacks].find(([, grids]) => grids.includes(homeGrid))?.[0];
    const nested = (stackId: string) => this.source.configuration.querySelector(`Grid [id="${CSS.escape(stackId)}"]`) !== null;
    const bars = [...this.stacks].filter(([stackId]) => stackId !== main && !nested(stackId)).flatMap(([, grids]) => grids);
    const tiles = bars.flatMap(gridId => this.items(this.grids.get(gridId)!)
      .map(item => this.convertItem(item, {gridId, node: null, screens: [], index: 0}))
      .filter(tile => tile?.targetPageId || tile?.interactions.click.length)) as Tile[];
    const size = gridSize(tiles.length, null, null);
    if (!size) return null;
    const page: Page = {id: createId(), name: this.options.menuLabel, ...size, gap: 5, background: null, tiles};
    const screen = {page, gridId: bars[0], fixed: false};
    this.screens.push(screen);
    return screen;
  }

  /**
   * Écarte les pages inutiles : celles qui n'ont pas de mot et ne mènent pas à une page qui
   * en a. Les cases qui les ouvraient sont retirées.
   */
  private keepUseful(menu: Screen | null): Screen[] {
    const useful = new Set(this.screens.filter(({page}) => page.id === this.homePageId
      || page.tiles.some(tile => tile.interactions.click.some(action => action === 'display' || action === 'speak'))).map(({page}) => page.id));
    for (let size = -1; size !== useful.size;) {
      size = useful.size;
      for (const {page} of this.screens) {
        if (page.tiles.some(tile => tile.targetPageId && tile.targetPageId !== this.homePageId && useful.has(tile.targetPageId))) useful.add(page.id);
      }
    }
    const kept = this.screens.filter(({page}) => useful.has(page.id));
    for (const {page, gridId} of kept) {
      page.tiles = page.tiles.filter(tile => {
        if (!tile.targetPageId || useful.has(tile.targetPageId)) return true;
        tile.targetPageId = null;
        this.lose(gridId, this.origins.get(tile.id)!);
        if (tile.interactions.click.length) return true;
        this.wantedImages.delete(tile.id);
        return false;
      });
    }
    if (menu && useful.has(menu.page.id)) {
      Object.assign(menu.page, gridSize(menu.page.tiles.length, null, null));
      menu.page.tiles.forEach((tile, i) => Object.assign(tile, {
        x: i % menu.page.columns, y: Math.floor(i / menu.page.columns), width: 1, height: 1,
      }));
    }
    // L'accueil d'abord : c'est l'ordre des listes de pages et de l'impression.
    return kept.sort((a, b) => Number(b.page.id === this.homePageId) - Number(a.page.id === this.homePageId));
  }

  /** Case qui ouvre le menu, à la même place sur toutes les pages qui se ressemblent. */
  private linkMenu(pages: Page[], menu: Page): void {
    for (const page of pages) {
      if (page !== menu) this.addLink(page, freeCells(page)[0], this.options.menuLabel, menu.id);
    }
  }

  private addLink(page: Page, cell: {x: number; y: number} | undefined, label: string, targetPageId: string): void {
    const place = cell ?? {x: page.columns - 1, y: page.rows++};
    const tile = createTile(place.x, place.y);
    tile.forms[0].text = label;
    tile.targetPageId = targetPageId;
    tile.interactions = {click: [], longPress: [], doubleClick: []};
    page.tiles.push(tile);
  }

  private place(page: Page, tile: Tile, item: Element, gridId: string): void {
    tile.x = Number(attribute(item, 'column')) || 0;
    tile.y = Number(attribute(item, 'row')) || 0;
    tile.width = Math.max(1, Number(attribute(item, 'columnSpan')) || 1);
    tile.height = Math.max(1, Number(attribute(item, 'rowSpan')) || 1);
    if (canPlace(page, tile)) {
      page.tiles.push(tile);
    } else {
      this.wantedImages.delete(tile.id);
      this.lose(gridId, this.origins.get(tile.id)!);
    }
  }

  // --- Cases ---------------------------------------------------------------------------

  /** Case fixe d'une grille, ou `null` si elle est vide ou sans équivalent. */
  private convertItem(item: Element, context: Context): Tile | null {
    if (is(item, STACK)) return this.convertNestedStack(item);
    if (!is(item, KEY)) return null;
    const label = text(item, 'textContent');
    const options = child(item, 'KeyOption') !== null;
    const behaviour = this.behaviour(item, context);
    if (behaviour === 'covered') return null;
    // « {CurrentDayOfWeek} » : texte calculé par LifeCompanion ; une option donne un contenu calculé (prédiction, notes, minuteur…).
    const computed = /\{\w+\}/.test(label) || options;
    if (!behaviour || computed) {
      if (behaviour === null || computed) this.lose(context.gridId, id(item));
      return null;
    }
    const image = attribute(item, 'imageId2');
    if (!label && !image) return null;
    const tile = this.tile(item, label, styleOf(item));
    tile.targetPageId = behaviour.target;
    tile.interactions = {click: behaviour.click, longPress: ['showForms'], doubleClick: []};
    if (behaviour.spoken && !sameWords(behaviour.spoken, label)) tile.forms[0].spokenText = behaviour.spoken;
    return tile;
  }

  /** Un mot ou un dossier de la liste de touches, à la place d'une case du modèle. */
  private convertWord(node: Element, cell: Element, {gridId}: Context): Tile | null {
    const label = text(node, 'text');
    if (!label && !attribute(node, 'imageId2')) return null;
    const cellStyle = styleOf(cell);
    const tile = this.tile(node, label, {
      background: color(attribute(node, 'backgroundColor')) ?? cellStyle.background,
      border: color(attribute(node, 'strokeColor')) ?? cellStyle.border,
      text: color(attribute(node, 'textColor')) ?? cellStyle.text,
    });
    const click: TileAction[] = [];
    const folder = type(node) === FOLDER_LINK ? this.nodes.get(attribute(node, 'linkedNodeId')) : is(node, FOLDER) ? node : null;
    const written = text(node, 'textToWrite');
    // Un dossier n'écrit que s'il a son propre texte (« Je veux… »).
    if (!folder || written) {
      if (attribute(node, 'enableWrite') !== 'false') click.push('display');
      if (attribute(node, 'enableSpeak') !== 'false') click.push('speak');
    }
    tile.interactions = {click, longPress: ['showForms'], doubleClick: []};
    tile.targetPageId = folder ? this.open(gridId, folder) : null;
    const spoken = text(node, 'textToSpeak') || written;
    if (click.length && spoken && !sameWords(spoken, label)) tile.forms[0].spokenText = spoken;
    return tile;
  }

  /** Pile posée dans une grille : une case qui ouvre sa première grille. */
  private convertNestedStack(stack: Element): Tile | null {
    const gridId = attribute(stack, 'displayed') || this.stacks.get(id(stack))?.[0] || '';
    const grid = this.grids.get(gridId);
    if (!grid) return null;
    const tile = this.tile(stack, text(stack, 'userName') || text(grid, 'userName'), {background: null, border: null, text: null});
    tile.targetPageId = this.open(gridId, null);
    tile.interactions = {click: [], longPress: [], doubleClick: []};
    return tile;
  }

  private tile(source: Element, label: string, style: TileStyle): Tile {
    const tile = createTile(0, 0);
    tile.forms[0].text = label;
    tile.style = style;
    this.origins.set(tile.id, id(source));
    const image = attribute(source, 'imageId2');
    if (image && attribute(source, 'enableImage') !== 'false') {
      const name = text(source, 'imageName');
      this.wantedImages.set(tile.id, {id: image, ownerId: id(source), name: name || label, words: [...new Set([label, name])].filter(Boolean), backdrop: backdrop(source, style)});
    }
    return tile;
  }

  /** Effet d'une case d'après ses actions, dans l'ordre. Une case sans action (titre) n'a pas d'effet. */
  private behaviour(item: Element, context: Context): Behaviour {
    const actions = activations(item);
    if (!actions.length) return {click: [], target: null, spoken: null};
    const click: TileAction[] = [];
    let gridId: string | null = null;
    let node: Element | null = null;
    let target: string | null = null;
    let spoken: string | null = null;
    let covered = 0;
    for (const action of actions) {
      const name = type(action);
      const stack = this.stacks.get(attribute(action, 'changedPageParentStackId')) ?? [];
      if (name === 'WriteLabelAction') click.push('display');
      else if (name === 'SpeakLabelAction') click.push('speak');
      else if (name === 'SpeakTextAction') {
        click.push('speak');
        spoken = text(action, 'textToSpeak');
      } else if (name === 'MoveToGridAction' || name === 'MoveToGridAndGoBackAction') {
        gridId = attribute(action, 'targetGridId');
      } else if (name === 'NextPageInStackAction' || name === 'PreviousPageInStackAction') {
        // Les pages d'une barre latérale sont déjà réunies.
        if (!context.screens.length && stack.includes(context.gridId)) covered++;
        else if (stack.length) gridId = neighbour(stack, stack.indexOf(context.gridId), name === 'NextPageInStackAction' ? 1 : -1);
      } else if (name === 'SelectSpecificKeyListAction') {
        node ??= this.nodes.get(attribute(action, 'linkedNodeId')) ?? null;
      } else if (name.startsWith('GoParent')) {
        const parent = context.node?.parentElement;
        // Au-dessus du dossier de départ, la liste ne s'affiche pas.
        if (parent && context.node !== this.defaultNode(context.gridId)) node = parent;
      } else if (/^(Next|Previous)InCurrentKeyList/.test(name)) {
        if (context.screens.length > 1) target = neighbour(context.screens, context.index, name.startsWith('Next') ? 1 : -1);
        else covered++;
      } else if (name === 'MoveToPreviousPartAction') {
        click.push('back');
      } else if (SENTENCE_BAR_ACTIONS.has(name)) covered++;
    }
    if (!gridId && node && this.listCells(context.gridId).length) gridId = context.gridId;
    if (gridId && this.grids.has(gridId)) target = this.open(gridId, node && is(node, FOLDER) ? node : node?.parentElement ?? null);
    if (target === this.homePageId) {
      click.push('home');
      target = null;
    } else if (target && target === context.screens[context.index]) {
      return 'covered';
    }
    if (click.length || target) return {click, target, spoken};
    return covered ? 'covered' : null;
  }

  // --- Liste de touches ----------------------------------------------------------------

  private items(grid: Element): Element[] {
    return [...child(grid, 'Grid')?.children ?? []].filter(element => COMPONENT.includes(element.tagName));
  }

  /** Cases d'une grille qui affichent la liste de touches, dans l'ordre de lecture. */
  private listCells(gridId: string): Element[] {
    const groups = new Map<string, Element[]>();
    for (const item of this.nodes.size ? this.items(this.grids.get(gridId)!) : []) {
      const option = [...item.children].find(element => element.tagName === 'KeyOption' && type(element) === LIST_OPTION);
      if (!option) continue;
      const level = `${attribute(option, 'specificLevel')}|${attribute(option, 'selectedLevel')}`;
      groups.set(level, [...groups.get(level) ?? [], item]);
    }
    // Une grille peut montrer plusieurs niveaux à la fois : le plus grand est celui des mots.
    const cells = [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
    const order = (cell: Element) => Number(attribute(cell, 'row')) * 1000 + Number(attribute(cell, 'column'));
    return cells.sort((a, b) => order(a) - order(b));
  }

  /**
   * Dossier montré à l'arrivée sur une grille : celui que choisissent les cases qui l'ouvrent,
   * ou les siennes (« Accueil ») ; sinon le haut de la liste.
   */
  private defaultNode(gridId: string): Element | null {
    const known = this.defaults.get(gridId);
    if (known !== undefined) return known;
    let found: Element | null = null;
    for (const [ownerId, grid] of this.grids) {
      for (const item of this.items(grid)) {
        const actions = activations(item);
        const selected = actions.find(action => type(action) === 'SelectSpecificKeyListAction');
        const moved = actions.find(action => type(action).startsWith('MoveToGrid'));
        const node = selected && this.nodes.get(attribute(selected, 'linkedNodeId'));
        if (!found && node && (moved ? attribute(moved, 'targetGridId') : ownerId) === gridId) found = node;
      }
    }
    found ??= this.source.keyList?.documentElement ?? null;
    while (found && children(found).length === 1 && is(children(found)[0], FOLDER)) found = children(found)[0];
    this.defaults.set(gridId, found);
    return found;
  }

  private readonly defaults = new Map<string, Element | null>();

  private lose(gridId: string, keyId: string): void {
    this.lost.set(gridId, (this.lost.get(gridId) ?? new Set()).add(keyId));
  }
}

/**
 * Retire les lignes et les colonnes sans case : celles de la barre de texte et des prédictions
 * de LifeCompanion, par exemple. Les pages d'une liste gardent leurs places d'une page à l'autre.
 */
function removeEmptyTracks(page: Page): void {
  const compact = (count: number, start: 'x' | 'y', length: 'width' | 'height') => {
    const used = Array.from({length: count}, (_, track) => page.tiles.some(tile => tile[start] <= track && track < tile[start] + tile[length]));
    for (const tile of page.tiles) tile[start] = used.slice(0, tile[start]).filter(Boolean).length;
    return Math.max(1, used.filter(Boolean).length);
  };
  page.columns = compact(page.columns, 'x', 'width');
  page.rows = compact(page.rows, 'y', 'height');
}

function neighbour(list: readonly string[], index: number, step: 1 | -1): string {
  return list[(index + step + list.length) % list.length];
}

/** Actions de la sélection d'une case (pas celles du survol). */
function activations(item: Element): Element[] {
  return [...item.querySelectorAll('Act, UseAction')].filter(action => {
    const group = action.parentElement!;
    return (attribute(group, 'etyp') || attribute(group, 'eventType') || 'ACTIVATION') === 'ACTIVATION';
  });
}

function children(node: Element): Element[] {
  return [...node.children].filter(element => element.tagName === 'KeyListNode');
}

function child(element: Element, tag: string): Element | null {
  return [...element.children].find(item => item.tagName === tag) ?? null;
}

function attribute(element: Element | null | undefined, name: string): string {
  return element?.getAttribute(name) ?? '';
}

/** Texte affichable d'un attribut : « null » et les retours à la ligne viennent de LifeCompanion. */
function text(element: Element, name: string): string {
  const value = attribute(element, name).replace(/&#39;/g, '\'').replace(/\s+/g, ' ').trim();
  return value === 'null' ? '' : value;
}

function id(element: Element): string {
  return attribute(element, 'id');
}

function type(element: Element): string {
  return attribute(element, 'ntyp') || attribute(element, 'nodeType');
}

function is(element: Element, types: readonly string[]): boolean {
  return types.includes(type(element));
}

function clamp(value: string, max: number): number {
  return Math.min(Math.max(1, Math.floor(Number(value)) || 1), max);
}

function sameWords(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/** Couleurs d'une case, sinon celles de sa grille, de sa pile ou de la configuration. */
function styleOf(item: Element): TileStyle {
  const read = (tag: string, name: string) => {
    for (let element: Element | null = item; element; element = element.parentElement) {
      const value = attribute(child(element, tag), name);
      if (value) return color(value);
    }
    return null;
  };
  return {background: read('KeyCompStyle', 'backgroundColor'), border: read('KeyCompStyle', 'strokeColor'), text: read('KeyTextStyle', 'color')};
}

/** Fond d'une image que LifeCompanion recolore en clair (icônes blanches sur des cases sombres). */
function backdrop(source: Element, style: TileStyle): string | null {
  if (attribute(source, 'enableReplaceColor') !== 'true') return null;
  const replacing = color(attribute(source, 'replacingColor'));
  return replacing && contrastRatio(replacing, '#ffffff') < 3 ? style.background ?? '#424242' : null;
}

/** « #rrggbbaa », ou « r;g;b;a » dans les anciennes versions ; `null` si elle est absente ou transparente. */
function color(value: string): string | null {
  const hex = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(value);
  if (hex) return hex[2] === '00' ? null : `#${hex[1].toLowerCase()}`;
  const parts = value.split(';').map(Number);
  if (parts.length < 3 || parts.some(part => Number.isNaN(part)) || parts[3] === 0) return null;
  return `#${parts.slice(0, 3).map(part => Math.min(255, Math.max(0, Math.round(part))).toString(16).padStart(2, '0')).join('')}`;
}
