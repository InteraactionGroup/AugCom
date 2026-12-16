import {TranslatableError} from '../i18n/translatable-error';
import {canPlace, createTile, freeCells} from '../model/board-editing';
import {PAGE_LIMITS} from '../model/board-validation';
import {Board, BOARD_SCHEMA_VERSION, Page, Tile, TileAction} from '../model/board.model';
import {createId, nowIso} from '../model/ids';
import {SnapRow, SnapSource} from './snap-reader';

/** Image à trouver pour une case : celle du fichier, ou un pictogramme d'AugCom pour l'un de ces mots. */
export type WantedImage = {imageId: number} | {words: string[]};

/** Ce qui n'a pas pu être repris, pour prévenir avant l'ajout. */
export interface SnapLosses {
  /** Cases sans équivalent (terminaisons, partage, tableau blanc…). */
  tiles: number;
  /** Cases qui ouvraient une page absente du fichier. */
  links: number;
  /** Cases avec un son enregistré : elles sont lues par la synthèse vocale. */
  sounds: number;
}

export interface SnapConversion {
  board: Board;
  /** Images à trouver, par identifiant de case. */
  wantedImages: Map<string, WantedImage>;
  /** Langue des mots de la grille (`fr`, `en`…), ou `null`. */
  language: string | null;
  losses: SnapLosses;
}

export interface SnapOptions {
  profileId: string;
  /** Nom de la grille si le fichier n'en donne pas. */
  fallbackName: string;
  /** Texte de la case qui ouvre la suite d'une page trop haute. */
  nextLabel: string;
}

/** Types de pages de Snap. */
const PAGE_TOOLBAR = 3;
const PAGE_MESSAGE_BAR = 4;

/** Types de contenu d'un bouton traités à part : prédiction de mots, touche de clavier, terminaison. */
const CONTENT_PREDICTION = 1;
const CONTENT_KEY = 2;
const CONTENT_INFLECTION = 3;

/**
 * Commandes d'un bouton (`$type`), relevées dans des fichiers réels : Snap ne documente pas
 * son format.
 */
const COMMAND_LINK = '2';
const COMMAND_MESSAGE = '3';
const COMMAND_KEYBOARD = '17';
const SIMPLE_COMMANDS: Record<string, TileAction | undefined> = {4: 'back', 5: 'home', 20: 'volumeUp', 21: 'volumeDown', 22: 'mute'};
/** `MessageAction` : 0 ajoute au message, 1 prononce sans ajouter. */
const MESSAGE_SPEAK_ONLY = 1;

interface Placed {
  tile: Tile;
  wanted: WantedImage | null;
  sound: boolean;
  /** Ouvrait une page absente du fichier. */
  brokenLink: boolean;
}

interface Layout {
  columns: number;
  rows: number;
  placements: SnapRow[];
}

interface Command {
  $type: string;
  LinkedPageId?: string;
  MessageAction?: number;
}

/**
 * Convertit un fichier Snap en grille AugCom :
 * - Snap enregistre plusieurs dispositions par page : celle de la taille choisie par
 *   l'auteur est prise, sinon la plus proche qui contient des cases ;
 * - les lignes sous l'écran (que Snap fait défiler) deviennent des pages « suite » ;
 * - la barre d'outils latérale de Snap est recopiée à gauche de chaque page.
 */
export function convertSnap(source: SnapSource, options: SnapOptions): SnapConversion {
  return new SnapConverter(source, options).convert();
}

class SnapConverter {
  private readonly wantedImages = new Map<string, WantedImage>();
  private readonly losses: SnapLosses = {tiles: 0, links: 0, sounds: 0};
  /** Identifiant AugCom de chaque page de Snap. */
  private readonly pageIds = new Map<string, string>();
  private readonly elements: Map<number, SnapRow>;
  /** Boutons par élément de page. */
  private readonly buttons: Map<number, SnapRow>;
  private readonly commands: Map<number, SnapRow>;
  private readonly links: Map<number, SnapRow>;
  private readonly layouts: Map<number, SnapRow[]>;
  private readonly placements: Map<number, SnapRow[]>;

  constructor(private readonly source: SnapSource, private readonly options: SnapOptions) {
    this.elements = new Map(source.elements.map(row => [Number(row['Id']), row]));
    this.buttons = new Map(source.buttons.map(row => [Number(row['ElementReferenceId']), row]));
    this.commands = new Map(source.commands.map(row => [Number(row['ButtonId']), row]));
    this.links = new Map(source.links.map(row => [Number(row['ButtonId']), row]));
    this.layouts = groupBy(source.layouts, 'PageId');
    this.placements = groupBy(source.placements, 'PageLayoutId');
  }

  convert(): SnapConversion {
    const {properties, pages} = this.source;
    const regular = pages.filter(page => {
      const type = Number(page['PageType']);
      return type !== PAGE_TOOLBAR && type !== PAGE_MESSAGE_BAR && this.chooseLayout(page, null) !== null;
    });
    for (const page of regular) this.pageIds.set(text(page['UniqueId']), createId());
    // Un .spb désigne souvent l'accueil de l'ensemble d'origine, absent du fichier.
    const first = regular.find(page => page['UniqueId'] !== properties['DashboardUniqueId']) ?? regular.at(0);
    const homePageId = this.pageIds.get(text(properties['DefaultHomePageUniqueId'])) ?? this.pageIds.get(text(first?.['UniqueId']));
    if (!homePageId) throw new TranslatableError('snap.error.empty');

    const toolbar = pages.find(page => Number(page['PageType']) === PAGE_TOOLBAR) ?? null;
    const now = nowIso();
    return {
      board: {
        id: createId(), schemaVersion: BOARD_SCHEMA_VERSION, profileId: this.options.profileId,
        name: text(properties['FriendlyName']) || this.options.fallbackName,
        createdAt: now, updatedAt: now, homePageId,
        pages: regular.flatMap(page => this.convertPage(page, toolbar)),
        metadata: {author: '', license: '', libraries: []},
      },
      wantedImages: this.wantedImages,
      language: /^[a-z]{2}(?=[_-]|$)/i.exec(text(properties['Language']))?.[0].toLowerCase() ?? null,
      losses: this.losses,
    };
  }

  private convertPage(page: SnapRow, toolbar: SnapRow | null): Page[] {
    const layout = this.chooseLayout(page, size(page['GridDimension']) ?? size(this.source.properties['GridDimension']))!;
    const bar = toolbar && this.chooseLayout(toolbar, {columns: 1, rows: layout.rows});
    const barColumns = bar && this.placedTiles(bar, false).length ? bar.columns : 0;
    const columns = Math.min(layout.columns + barColumns, PAGE_LIMITS.maxColumns);
    const name = text(page['Title']);
    const background = color(page['BackgroundColor']) ?? color(this.source.properties['PageBackgroundColor']);

    const placed = this.placedTiles(layout, true);
    const last = Math.max(0, ...placed.map(({tile}) => Math.floor(tile.y / layout.rows)));
    const screens = Array.from({length: last + 1}, (_, index): Page => ({
      id: index === 0 ? this.pageIds.get(text(page['UniqueId']))! : createId(),
      name: index === 0 ? name : `${name} (${index + 1})`.trim(),
      columns, rows: layout.rows, gap: 5, background, tiles: [],
    }));
    // Les cases visibles d'abord : si deux cases se recouvrent, la case masquée cède la place.
    placed.sort((a, b) => Number(a.tile.hidden) - Number(b.tile.hidden));
    for (const item of placed) {
      const screen = screens[Math.floor(item.tile.y / layout.rows)];
      item.tile.x += barColumns;
      item.tile.y %= layout.rows;
      item.tile.width = Math.min(item.tile.width, columns - item.tile.x);
      item.tile.height = Math.min(item.tile.height, layout.rows - item.tile.y);
      this.put(screen, item);
    }
    // Une page de suite sans case visible n'aurait rien à montrer.
    const kept = screens.filter((screen, index) => index === 0 || screen.tiles.some(tile => !tile.hidden));
    if (bar && barColumns) {
      kept.forEach(screen => this.addToolbar(screen, bar, barColumns));
    }
    kept.slice(0, -1).forEach((screen, index) => this.addNextTile(screen, kept[index + 1].id));
    return kept;
  }

  /** Ajoute une case à sa page, ou la compte comme perdue si sa place n'existe pas ou est prise. */
  private put(page: Page, item: Placed): void {
    const {tile} = item;
    if (!canPlace(page, tile)) {
      if (!tile.hidden) this.losses.tiles++;
      return;
    }
    page.tiles.push(tile);
    if (item.wanted) this.wantedImages.set(tile.id, item.wanted);
    if (tile.hidden) return;
    if (item.sound) this.losses.sounds++;
    if (item.brokenLink) this.losses.links++;
  }

  /** Barre d'outils dans les colonnes de gauche ; ses cases hors de l'écran prennent les places libres. */
  private addToolbar(page: Page, bar: Layout, columns: number): void {
    const later: Placed[] = [];
    for (const item of this.placedTiles(bar, false)) {
      if (item.tile.x + item.tile.width <= columns && canPlace(page, item.tile)) this.put(page, item);
      else later.push(item);
    }
    for (const item of later) {
      const cell = freeCells(page).find(({x}) => x < columns);
      if (!cell) return;
      Object.assign(item.tile, cell, {width: 1, height: 1});
      this.put(page, item);
    }
  }

  /** Case qui ouvre la suite : dernière place libre, sinon une ligne de plus. */
  private addNextTile(page: Page, targetPageId: string): void {
    let cell = freeCells(page).at(-1);
    if (!cell) {
      cell = {x: page.columns - 1, y: page.rows};
      page.rows++;
    }
    const tile = createTile(cell.x, cell.y);
    tile.forms[0].text = this.options.nextLabel;
    tile.targetPageId = targetPageId;
    tile.interactions = {click: [], longPress: [], doubleClick: []};
    page.tiles.push(tile);
  }

  /** Disposition de la taille voulue, sinon la plus proche ; à égalité, la plus remplie. */
  private chooseLayout(page: SnapRow, wanted: {columns: number; rows: number} | null): Layout | null {
    let best: Layout | null = null;
    let bestDistance = Infinity;
    for (const row of this.layouts.get(Number(page['Id'])) ?? []) {
      const dimension = size(row['PageLayoutSetting']);
      const placements = this.placements.get(Number(row['Id']));
      if (!dimension || !placements) continue;
      const distance = wanted ? Math.abs(dimension.columns - wanted.columns) + Math.abs(dimension.rows - wanted.rows) : 0;
      if (!best || distance < bestDistance || (distance === bestDistance && placements.length > best.placements.length)) {
        best = {...dimension, placements};
        bestDistance = distance;
      }
    }
    return best;
  }

  /** Cases d'une disposition, avec des identifiants neufs ; sur une page (pas la barre d'outils), masquées comprises. */
  private placedTiles(layout: Layout, onPage: boolean): Placed[] {
    const result: Placed[] = [];
    for (const placement of layout.placements) {
      const hidden = placement['Visible'] === 0;
      if (hidden && !onPage) continue;
      const position = pair(placement['GridPosition']);
      const span = pair(placement['GridSpan']) ?? [1, 1];
      const button = this.buttons.get(Number(placement['ElementReferenceId']));
      if (!position || !button) continue;
      const item = this.convertButton(button, onPage && !hidden);
      if (!item) continue;
      Object.assign(item.tile, {x: position[0], y: position[1], width: Math.max(1, span[0]), height: Math.max(1, span[1]), hidden});
      result.push(item);
    }
    return result;
  }

  /** Case d'un bouton, ou `null` s'il n'a pas d'équivalent dans AugCom. */
  private convertButton(button: SnapRow, countLoss: boolean): Placed | null {
    const content = Number(button['ContentType'] ?? 0);
    const message = text(button['Message']);
    const label = text(button['Label']) || message;
    const wanted = this.wantedImage(button, label);
    // Emplacement vide à l'écran (prédiction de mots) : rien à signaler.
    if (!label && !wanted) return null;
    const behaviour = this.behaviour(button);
    if (content === CONTENT_PREDICTION || content === CONTENT_INFLECTION || behaviour === null
      || (content === CONTENT_KEY && text(button['SerializedContentTypeHandler']) !== 'RegularKey')) {
      if (countLoss) this.losses.tiles++;
      return null;
    }

    const element = this.elements.get(Number(button['ElementReferenceId']));
    const tile = createTile(0, 0);
    tile.forms[0].text = label;
    tile.forms[0].spokenText = message && message !== label ? message : null;
    tile.targetPageId = behaviour.target;
    tile.interactions = {click: behaviour.click, longPress: ['showForms'], doubleClick: []};
    tile.style = {
      background: color(element?.['BackgroundColor']),
      border: Number(button['BorderThickness'] ?? 0) > 0 ? color(button['BorderColor']) : null,
      text: color(element?.['ForegroundColor']),
    };
    return {tile, wanted, sound: Number(button['MessageRecordingId'] ?? 0) > 0, brokenLink: behaviour.brokenLink};
  }

  /** Effet d'un bouton, ou `null` si aucune de ses commandes n'existe dans AugCom. */
  private behaviour(button: SnapRow): {click: TileAction[]; target: string | null; brokenLink: boolean} | null {
    const commands = this.readCommands(button);
    // Un mot du vocabulaire n'a pas de commande : il s'ajoute au message.
    if (!commands.length) return {click: ['display', 'speak'], target: null, brokenLink: false};
    const click: TileAction[] = [];
    let target: string | null = null;
    let brokenLink = false;
    for (const command of commands) {
      if (command.$type === COMMAND_MESSAGE) {
        if (command.MessageAction !== MESSAGE_SPEAK_ONLY) click.push('display');
        click.push('speak');
      } else if (command.$type === COMMAND_LINK || command.$type === COMMAND_KEYBOARD) {
        const id = command.$type === COMMAND_KEYBOARD
          ? this.source.properties['DefaultKeyboardPageUniqueId']
          : command.LinkedPageId ?? this.links.get(Number(button['Id']))?.['PageUniqueId'];
        target = this.pageIds.get(text(id)) ?? null;
        brokenLink = target === null;
      } else {
        const action = SIMPLE_COMMANDS[command.$type];
        if (action) click.push(action);
      }
    }
    return click.length || target || brokenLink ? {click, target, brokenLink} : null;
  }

  /** Commandes du bouton ; une suite illisible est ignorée (le bouton ajoute alors son texte au message). */
  private readCommands(button: SnapRow): Command[] {
    try {
      const value = JSON.parse(text(this.commands.get(Number(button['Id']))?.['SerializedCommands'])) as {$values?: unknown} | null;
      const list: unknown[] = Array.isArray(value?.$values) ? value.$values : [];
      return list.filter((item): item is Command => typeof (item as Command | null)?.$type === 'string');
    } catch {
      return [];
    }
  }

  private wantedImage(button: SnapRow, label: string): WantedImage | null {
    const imageId = Number(button['PageSetImageId'] ?? 0);
    if (this.source.images.has(imageId)) return {imageId};
    if (!label || (!imageId && !Number(button['LibrarySymbolId'] ?? 0))) return null;
    // « personnes (8) » : le numéro de page ajouté par l'auteur ne fait pas partie du mot.
    const words = [label, label.replace(/\s*\([^)]*\)$/, ''), text(button['Message'])];
    return {words: [...new Set(words.filter(Boolean))]};
  }
}

function groupBy(rows: SnapRow[], key: string): Map<number, SnapRow[]> {
  const groups = new Map<number, SnapRow[]>();
  for (const row of rows) {
    const id = Number(row[key]);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Deux entiers positifs en tête d'un texte : « 2,3 », « 10,8,True,0 ». */
function pair(value: unknown): [number, number] | null {
  const match = /^(\d+),(\d+)(?:,|$)/.exec(text(value));
  return match ? [Number(match[1]), Number(match[2])] : null;
}

function size(value: unknown): {columns: number; rows: number} | null {
  const numbers = pair(value);
  if (!numbers || !numbers[0] || !numbers[1]) return null;
  // Une ligne reste disponible pour la case « suite ».
  return {columns: Math.min(numbers[0], PAGE_LIMITS.maxColumns), rows: Math.min(numbers[1], PAGE_LIMITS.maxRows - 1)};
}

/** Couleur ARGB sur 32 bits signés ; `null` si elle est absente ou transparente. */
function color(value: unknown): string | null {
  if (typeof value !== 'number') return null;
  const argb = value >>> 0;
  return argb >>> 24 === 0 ? null : `#${(argb & 0xffffff).toString(16).padStart(6, '0')}`;
}
