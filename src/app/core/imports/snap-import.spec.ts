import {TestBed} from '@angular/core/testing';
import type {SqlValue} from 'sql.js';
import {parseBoard} from '../model/board-validation';
import {Page} from '../model/board.model';
import {createId} from '../model/ids';
import {PictogramService} from '../pictograms/pictogram.service';
import {APP_DB_NAME, AppDatabase} from '../storage/app-database';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';
import {convertSnap} from './snap-converter';
import {SnapImportService} from './snap-import.service';
import {SnapRow, SnapSource} from './snap-reader';
import {isSqliteFile, loadSqlite} from './sqlite';

const WHITE = 0xffffffff | 0;

interface ButtonSpec {
  at: string;
  span?: string;
  label?: string | null;
  message?: string;
  commands?: object[];
  content?: number;
  handler?: string;
  visible?: number;
  symbol?: number;
  image?: number;
  sound?: number;
  background?: number;
  border?: [color: number, thickness: number];
}

/** Petit ensemble de pages au format de Snap ; chaque page a une ou plusieurs dispositions. */
class SnapBuilder {
  readonly source: SnapSource = {
    properties: {FriendlyName: 'Essai', Language: 'fr_FR', GridDimension: '3,2', DefaultHomePageUniqueId: 'home', DashboardUniqueId: 'dash'},
    pages: [], layouts: [], placements: [], elements: [], buttons: [], commands: [], links: [], images: new Map(),
  };
  private nextId = 1;

  page(id: string, layouts: Record<string, ButtonSpec[]>, values: SnapRow = {}): this {
    const pageId = this.nextId++;
    this.source.pages.push({Id: pageId, UniqueId: id, Title: id, PageType: 1, GridDimension: null, BackgroundColor: null, ...values});
    for (const [setting, buttons] of Object.entries(layouts)) {
      const layoutId = this.nextId++;
      this.source.layouts.push({Id: layoutId, PageLayoutSetting: `${setting},False,0`, PageId: pageId});
      for (const button of buttons) this.button(pageId, layoutId, button);
    }
    return this;
  }

  private button(pageId: number, layoutId: number, spec: ButtonSpec): void {
    const id = this.nextId++;
    this.source.elements.push({Id: id, ElementType: 0, PageId: pageId, BackgroundColor: spec.background ?? null, ForegroundColor: null});
    this.source.placements.push({Id: id, GridPosition: spec.at, GridSpan: spec.span ?? '1,1', Visible: spec.visible ?? 1, ElementReferenceId: id, PageLayoutId: layoutId});
    this.source.buttons.push({
      Id: id, ElementReferenceId: id, Label: spec.label === undefined ? 'mot' : spec.label, Message: spec.message ?? null,
      ContentType: spec.content ?? 6, SerializedContentTypeHandler: spec.handler ?? null, LibrarySymbolId: spec.symbol ?? 0,
      PageSetImageId: spec.image ?? 0, MessageRecordingId: spec.sound ?? 0, BorderColor: spec.border?.[0] ?? null, BorderThickness: spec.border?.[1] ?? 0,
    });
    this.source.commands.push({Id: id, ButtonId: id, SerializedCommands: JSON.stringify({$type: '1', $values: spec.commands ?? []})});
  }

  convert() {
    const result = convertSnap(this.source, {profileId: 'p', fallbackName: 'fichier', nextLabel: 'Suite'});
    // Toute grille convertie doit être acceptée par la validation complète.
    expect(parseBoard(result.board)).toStrictEqual(result.board);
    return result;
  }
}

const labels = (page: Page) => page.tiles.map(tile => tile.forms[0].text);
const link = (id: string) => ({$type: '2', LinkedPageId: id, IsVisit: false});

describe('Conversion d\'un fichier TD Snap', () => {
  it('cases : place, textes, couleurs, et actions tirées des commandes', () => {
    const {board} = new SnapBuilder().page('home', {
      '3,2': [
        {at: '0,0', label: 'je', content: 4, background: 0xffff0000 | 0, border: [WHITE, 3]},
        {at: '1,0', span: '2,1', label: 'seul', message: 'je veux être seul', commands: [{$type: '3', MessageAction: 0}], border: [WHITE, 0]},
        {at: '0,1', label: 'plus fort', commands: [{$type: '20'}, {$type: '3', MessageAction: 1}], background: 0x00ffffff},
        {at: '1,1', label: 'retour', commands: [{$type: '4'}], visible: 0},
      ],
    }).convert();
    expect(board).toMatchObject({name: 'Essai', profileId: 'p', homePageId: board.pages[0].id});
    const [je, seul, plus, retour] = board.pages[0].tiles;
    expect(je).toMatchObject({x: 0, y: 0, style: {background: '#ff0000', border: '#ffffff', text: null}, interactions: {click: ['display', 'speak']}});
    expect(seul).toMatchObject({x: 1, width: 2, style: {border: null}, interactions: {click: ['display', 'speak']}});
    expect(seul.forms[0]).toMatchObject({text: 'seul', spokenText: 'je veux être seul'});
    expect(plus).toMatchObject({style: {background: null}, interactions: {click: ['volumeUp', 'speak']}});
    expect(retour).toMatchObject({hidden: true, interactions: {click: ['back']}});
  });

  it('dossiers : page ouverte ; page absente du fichier signalée, la case reste', () => {
    const {board, losses} = new SnapBuilder()
      .page('home', {'3,2': [{at: '0,0', label: 'jeux', commands: [link('jeux'), {$type: '3', MessageAction: 1}]}, {at: '1,0', label: 'perdu', commands: [link('absente')]}]})
      .page('jeux', {'3,2': [{at: '0,0'}]}).convert();
    const [games, lost] = board.pages[0].tiles;
    expect(games).toMatchObject({targetPageId: board.pages[1].id, interactions: {click: ['speak']}});
    expect(lost).toMatchObject({targetPageId: null, interactions: {click: []}});
    expect(losses).toEqual({tiles: 0, links: 1, sounds: 0});
  });

  it('disposition : celle de la taille voulue, sinon la plus proche qui a des cases', () => {
    const {board} = new SnapBuilder()
      .page('home', {'6,6': [{at: '5,5'}], '3,2': [{at: '2,1', label: 'choisie'}]})
      .page('propre', {'3,2': [{at: '0,0'}], '4,4': [{at: '3,3', label: 'à sa taille'}]}, {GridDimension: '4,4'})
      .page('proche', {'3,2': [], '3,3': [{at: '0,0', label: 'proche'}], '9,9': [{at: '0,0'}]}).convert();
    expect(board.pages.map(page => [page.columns, page.rows, ...labels(page)])).toEqual([[3, 2, 'choisie'], [4, 4, 'à sa taille'], [3, 3, 'proche']]);
  });

  it('page qui défile : pages de suite reliées, case « Suite » à la dernière place libre ou sur une ligne ajoutée', () => {
    const row = (y: number, count: number) => Array.from({length: count}, (_, x) => ({at: `${x},${y}`, label: `${x}${y}`}));
    const {board} = new SnapBuilder().page('home', {'3,2': [...row(0, 3), ...row(1, 3), ...row(2, 2), ...row(5, 1)]}).convert();
    expect(board.pages.map(page => page.name)).toEqual(['home', 'home (2)', 'home (3)']);
    const [first, second, third] = board.pages;
    expect(first.rows).toBe(3);
    expect(first.tiles.at(-1)).toMatchObject({x: 2, y: 2, targetPageId: second.id, interactions: {click: []}});
    expect(second.rows).toBe(2);
    expect(second.tiles.at(-1)).toMatchObject({x: 2, y: 1, targetPageId: third.id});
    expect(third.tiles).toHaveLength(1);
    expect(third.tiles[0]).toMatchObject({x: 0, y: 1});
  });

  it('barre d\'outils recopiée à gauche de chaque page ; barre de message ignorée', () => {
    const {board} = new SnapBuilder()
      .page('barre', {'1,2': [{at: '0,0', label: 'accueil', commands: [{$type: '5'}]}, {at: '0,7', label: 'jeux', commands: [link('jeux')]}, {at: '0,1', label: 'cachée', visible: 0}]}, {PageType: 3})
      .page('message', {'3,2': [{at: '0,0', label: 'Speak'}]}, {PageType: 4})
      .page('home', {'3,2': [{at: '0,0', label: 'un'}]})
      .page('jeux', {'3,2': [{at: '2,1', label: 'balle'}]}).convert();
    expect(board.pages.map(page => [page.columns, ...labels(page)])).toEqual([[4, 'un', 'accueil', 'jeux'], [4, 'balle', 'accueil', 'jeux']]);
    expect(board.pages[0].tiles[0].x).toBe(1);
    expect(board.pages[0].tiles[2]).toMatchObject({x: 0, y: 1, targetPageId: board.pages[1].id});
  });

  it('cases sans équivalent comptées ; emplacements vides et cases masquées non signalés', () => {
    const {board, losses} = new SnapBuilder().page('home', {
      '3,2': [
        {at: '0,0', label: null, content: 1}, {at: '1,0', label: 'singulier/pluriel', content: 3}, {at: '2,0', label: 'tableau blanc', commands: [{$type: '29'}]},
        {at: '0,1', label: 'Majuscule', content: 2, handler: 'Shift', visible: 0}, {at: '1,1', label: 'a', content: 2, handler: 'RegularKey', sound: 4},
        {at: '1,1', label: 'dessous'},
      ],
    }).convert();
    expect(labels(board.pages[0])).toEqual(['a']);
    expect(losses).toEqual({tiles: 3, links: 0, sounds: 1});
  });

  it('images : celle du fichier, sinon les mots à chercher, sans le numéro de page', () => {
    const builder = new SnapBuilder().page('home', {'3,2': [{at: '0,0', image: 7}, {at: '1,0', label: 'personnes (8)', symbol: 12}, {at: '2,0', label: 'texte seul'}]});
    builder.source.images.set(7, new Uint8Array([1]));
    const {board, wantedImages, language} = builder.convert();
    const [photo, people, plain] = board.pages[0].tiles;
    expect(wantedImages.get(photo.id)).toEqual({imageId: 7});
    expect(wantedImages.get(people.id)).toEqual({words: ['personnes (8)', 'personnes']});
    expect(wantedImages.has(plain.id)).toBe(false);
    expect(language).toBe('fr');
  });

  it('accueil absent du fichier (.spb) : première page qui n\'est pas le tableau de bord ; fichier sans case refusé', () => {
    const builder = new SnapBuilder().page('dash', {'3,2': [{at: '0,0'}]}).page('chanson', {'3,2': [{at: '0,0'}]});
    const {board} = builder.convert();
    expect(board.pages.find(page => page.id === board.homePageId)?.name).toBe('chanson');
    expect(() => new SnapBuilder().page('home', {'3,2': []}).convert()).toThrow('aucune page avec des cases');
  });
});

describe('SnapImportService', () => {
  beforeEach(() => TestBed.configureTestingModule({providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}]}));
  afterEach(() => TestBed.inject(AppDatabase).deleteForTests());

  /** Vraie base SQLite, écrite avec sql.js. */
  async function snapFile(source: SnapSource, images: Record<number, Uint8Array> = {}): Promise<File> {
    const db = new (await loadSqlite(document.baseURI)).Database();
    const insert = (table: string, rows: SnapRow[]) => {
      const columns = Object.keys(rows[0] ?? {Id: 0});
      db.run(`CREATE TABLE ${table} (${columns.join(', ')})`);
      for (const row of rows) db.run(`INSERT INTO ${table} VALUES (${columns.map(() => '?').join(', ')})`, columns.map((column): SqlValue => row[column]));
    };
    insert('PageSetProperties', [source.properties]);
    insert('Page', source.pages);
    insert('PageLayout', source.layouts);
    insert('ElementPlacement', source.placements);
    insert('ElementReference', source.elements);
    insert('Button', source.buttons);
    insert('CommandSequence', source.commands);
    insert('PageSetData', Object.entries(images).map(([id, data]) => ({Id: Number(id), Identifier: `IMG:${id}`, Data: data})));
    const file = new File([db.export()], 'essai.spb');
    db.close();
    return file;
  }

  async function png(): Promise<Uint8Array> {
    const canvas = Object.assign(document.createElement('canvas'), {width: 4, height: 4});
    canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
    const blob = await new Promise<Blob>(resolve => canvas.toBlob(result => resolve(result!)));
    return new Uint8Array(await blob.arrayBuffer());
  }

  it('lit le fichier, puis ajoute la grille avec ses images et les pictogrammes trouvés', async () => {
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    const match = {library: 'essai', path: 'soleil.svg', keyword: 'soleil', score: 0};
    const search = vi.spyOn(TestBed.inject(PictogramService), 'match').mockResolvedValue({words: new Map([['soleil', match]]), verbs: new Map()});
    const {source} = new SnapBuilder().page('home', {
      '3,2': [{at: '0,0', label: 'photo', image: 7}, {at: '1,0', label: 'soleil (3)', symbol: 1}, {at: '2,0', label: 'inconnu', symbol: 2}, {at: '0,1', label: 'abîmée', image: 8}],
    });
    const file = await snapFile(source, {7: await png(), 8: new Uint8Array([1, 2, 3])});
    expect(await isSqliteFile(file)).toBe(true);

    const service = TestBed.inject(SnapImportService);
    const draft = await service.read(file);
    expect(workspace.boards()).toHaveLength(1);
    expect(await service.add(draft)).toEqual({wanted: 4, found: 2});
    expect(search).toHaveBeenCalledWith(['soleil (3)', 'soleil', 'inconnu'], 'fr');

    const repository = TestBed.inject(AugcomRepository);
    const board = (await repository.getBoard(draft.board.id))!;
    const media = await repository.listMedia(workspace.profile()!.id);
    expect(media).toHaveLength(1);
    expect(board.pages[0].tiles.map(tile => tile.forms[0].image)).toEqual([
      {kind: 'media', mediaId: media[0].id}, {kind: 'library', library: 'essai', path: 'soleil.svg'}, null, null,
    ]);
    expect(board.metadata.libraries).toEqual(['essai']);
    expect(workspace.boards()).toHaveLength(2);
  });

  it('refuse une base SQLite qui ne vient pas de Snap, et reconnaît les autres fichiers', async () => {
    await TestBed.inject(WorkspaceService).start();
    const db = new (await loadSqlite(document.baseURI)).Database();
    db.run('CREATE TABLE autre (id)');
    const file = new File([db.export()], 'autre.spb');
    db.close();
    await expect(TestBed.inject(SnapImportService).read(file)).rejects.toThrow('pas un fichier TD Snap');
    expect(await isSqliteFile(new Blob(['{"format":"augcom"}']))).toBe(false);
  });
});
