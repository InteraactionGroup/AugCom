import {TestBed} from '@angular/core/testing';
import {isZipFile, readZip} from '../../shared/unzip';
import {parseBoard} from '../model/board-validation';
import {Page, Tile} from '../model/board.model';
import {createId} from '../model/ids';
import {PictogramService} from '../pictograms/pictogram.service';
import {APP_DB_NAME, AppDatabase} from '../storage/app-database';
import {AugcomRepository} from '../storage/augcom-repository';
import {WorkspaceService} from '../storage/workspace.service';
import {convertLifeCompanion} from './life-companion-converter';
import {LifeCompanionImportService} from './life-companion-import.service';

/** Archive ZIP ; les fichiers sont compressés, sauf ceux de `stored`. */
async function zip(files: Record<string, string | Blob>, stored: string[] = []): Promise<File> {
  const parts: BlobPart[] = [];
  const directory: BlobPart[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const [name, content] of Object.entries(files)) {
    const raw = new Blob([content]);
    const data = stored.includes(name) ? raw : await new Response(raw.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob();
    const path = new TextEncoder().encode(name);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(26, path.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(10, stored.includes(name) ? 0 : 8, true);
    central.setUint32(20, data.size, true);
    central.setUint32(24, raw.size, true);
    central.setUint16(28, path.length, true);
    central.setUint32(42, offset, true);
    parts.push(local, path, data);
    directory.push(central, path);
    offset += 30 + path.length + data.size;
    directorySize += 46 + path.length;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, directorySize, true);
  end.setUint32(16, offset, true);
  return new File([...parts, ...directory, end], 'essai.lcc');
}

const act = (...actions: string[]) => `<UAM ntyp="SUAM"><UAE><Acts etyp="ACTIVATION">${actions.map(a => `<Act ntyp=${a}/>`).join('')}</Acts></UAE></UAM>`;
const key = (id: string, at: [number, number], attributes: string, content = '') =>
  `<Cmp ntyp="GPKC" id="${id}" row="${at[0]}" column="${at[1]}" rowSpan="1" columnSpan="1" ${attributes}>${content}</Cmp>`;
const grid = (id: string, size: [number, number], keys: string, style = '') =>
  `<Cmp ntyp="GridPartGridComponent" id="${id}" userName="${id}">${style}<Grid row="${size[0]}" column="${size[1]}">${keys}</Grid></Cmp>`;
const listKey = (id: string, at: [number, number]) =>
  key(id, at, 'textContent="exemple"', '<KeyOption ntyp="KeyListNodeKeyOption" selectedLevel="1" specificLevel="false"/>');

const CONFIGURATION = `<Cmp ntyp="LCConfigurationComponent" id="root" firstSelectionPartId="picto"><Components>
  <Cmp ntyp="StackComponent" id="main" displayed="picto"><StackGrid>
    ${grid('picto', [3, 3],
      key('home', [0, 0], 'textContent="ACCUEIL"', act('"SelectSpecificKeyListAction" linkedNodeId="words"'))
      + key('say', [0, 2], 'textContent="DIRE"', act('"SpeakAllTextAction"'))
      + listKey('l1', [1, 0]) + listKey('l2', [1, 1])
      + key('more', [1, 2], 'textContent="mots"', act('"NextInCurrentKeyListAction"'))
      + key('up', [2, 2], 'textContent="Retour" imageId2="arrow" enableReplaceColor="true" replacingColor="#ffffffff"',
        act('"GoParentOrExecuteNextCurrentKeyNodeAction"', '"SelectSpecificKeyListAction" linkedNodeId="words"')),
      '<KeyCompStyle backgroundColor="#424242ff"/>')}
    ${grid('keyboard', [4, 3],
      key('a', [2, 0], 'textContent="a"', act('"WriteLabelAction"'))
      + key('b', [2, 2], 'textContent="b"', act('"WriteLabelAction"', '"SpeakLabelAction"'))
      + key('title', [3, 0], 'textContent="Lettres"') + key('blank', [3, 1], 'textContent="null"')
      + key('date', [3, 2], 'textContent="{CurrentDay}"', act('"SpeakLabelAction"')))}
    ${grid('game', [1, 1], key('score', [0, 0], 'textContent="Jouer"', act('"GameAddCurrentScoreAction" toAdd="1"')))}
  </StackGrid></Cmp>
  <Cmp ntyp="StackComponent" id="bar" displayed="bar1"><KeyCompStyle backgroundColor="#01579bff"/><StackGrid>
    ${grid('bar1', [3, 1],
      key('m1', [0, 0], 'textContent="Clavier"', act('"MoveToGridAction" targetGridId="keyboard"'))
      + key('m2', [1, 0], 'textContent="Jeu"', act('"MoveToGridAction" targetGridId="game"'))
      + key('m3', [2, 0], 'textContent="bas"', act('"NextPageInStackAction" changedPageParentStackId="bar"')))}
    ${grid('bar2', [1, 1], key('m4', [0, 0], 'textContent="picto"',
      act('"SelectSpecificKeyListAction" linkedNodeId="words"', '"MoveToGridAction" targetGridId="picto"')))}
  </StackGrid></Cmp></Components><VoiceParameter voiceLanguage="fr-FR"/></Cmp>`;

const KEY_LIST = `<KeyListNode ntyp="KLN" id="top"><KeyListNode ntyp="KLN" id="other" text="Autre"/>
  <KeyListNode ntyp="KLN" id="words" text="Mots">
    <KeyListNode ntyp="KLL" id="w1" text="Manger" textToWrite="mange" textToSpeak="mange" imageId2="eat" imageName="manger" backgroundColor="#ff9fcfff"/>
    <KeyListNode ntyp="KLN" id="fruits" text="Fruits " enableWrite="false" enableSpeak="false">
      <KeyListNode ntyp="KLL" id="w2" text="pomme" imageId2="apple" imageName="pomme"/>
    </KeyListNode>
    <KeyListNode ntyp="KeyListLinkLeaf" id="link" text="Encore des fruits" linkedNodeId="fruits"/>
  </KeyListNode></KeyListNode>`;

const DESCRIPTION = '<ConfigurationDescription configurationName="Essai" configurationAuthor="Moi"/>';

const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
const options = {profileId: 'p', fallbackName: 'fichier', nextLabel: 'Suite', menuLabel: 'Menu'};

describe('Archive ZIP', () => {
  it('lit les fichiers compressés ou non, à la demande', async () => {
    const file = await zip({'a/é.txt': 'bonjour'.repeat(50), 'b.txt': 'tel quel'}, ['b.txt']);
    const entries = await readZip(file);
    expect([...entries.keys()]).toStrictEqual(['a/é.txt', 'b.txt']);
    expect(await (await entries.get('a/é.txt')!.read()).text()).toBe('bonjour'.repeat(50));
    expect(await (await entries.get('b.txt')!.read()).text()).toBe('tel quel');
    expect(await isZipFile(new Blob(['PK\u0003\u0004…']))).toBe(true);
    expect(await isZipFile(new Blob(['PK']))).toBe(false);
  });

  it('refuse une archive sans sommaire', async () => {
    await expect(readZip(new Blob(['PK\u0003\u0004 coupée']))).rejects.toThrow('sommaire');
  });
});

describe('Conversion LifeCompanion', () => {
  const convert = (configuration = CONFIGURATION, keyList: string | null = KEY_LIST) =>
    convertLifeCompanion({configuration: parse(configuration), keyList: keyList && parse(keyList) || null, description: parse(DESCRIPTION)}, options);
  const word = (tile: Tile) => tile.forms[0].text;
  const find = (page: Page, text: string) => page.tiles.find(tile => word(tile) === text)!;

  it('une page par dossier de la liste de touches, avec suite, menu et retour', () => {
    const {board, language} = convert();
    expect(() => parseBoard(board)).not.toThrow();
    expect([board.name, board.metadata.author, language]).toStrictEqual(['Essai', 'Moi', 'fr']);
    const page = (name: string) => board.pages.find(item => item.name === name)!;
    expect(board.pages.map(item => item.name).sort()).toStrictEqual(['Fruits', 'Menu', 'Mots', 'Mots (2)', 'keyboard']);
    const [home] = board.pages;
    expect([home.name, home.id]).toStrictEqual(['Mots', board.homePageId]);

    expect(home.tiles.map(tile => [word(tile), tile.y, tile.x])).toStrictEqual([
      ['ACCUEIL', 0, 0], ['Manger', 1, 0], ['Fruits', 1, 1], ['mots', 1, 2], ['Retour', 2, 2], ['Menu', 0, 1],
    ]);
    expect(find(home, 'Manger')).toMatchObject({
      style: {background: '#ff9fcf'}, interactions: {click: ['display', 'speak']}, forms: [{text: 'Manger', spokenText: 'mange'}],
    });
    expect(find(home, 'Fruits')).toMatchObject({interactions: {click: []}, targetPageId: page('Fruits').id, style: {background: '#424242'}});
    expect(find(home, 'mots').targetPageId).toBe(page('Mots (2)').id);
    expect(find(page('Mots (2)'), 'mots')).toMatchObject({targetPageId: null, interactions: {click: ['home']}});
    expect(find(page('Mots (2)'), 'Encore des fruits').targetPageId).toBe(page('Fruits').id);
    expect(find(page('Fruits'), 'Retour')).toMatchObject({targetPageId: null, interactions: {click: ['home']}});
    expect(find(page('Fruits'), 'mots')).toBeUndefined();
  });

  it('réunit les barres, écarte les jeux, retire les lignes vides du clavier et compte les pertes', () => {
    const {board, losses} = convert();
    const menu = board.pages.find(page => page.name === 'Menu')!;
    expect(menu.tiles.map(word)).toStrictEqual(['Clavier', 'picto']);
    expect(menu).toMatchObject({columns: 2, rows: 1});
    expect(menu.tiles[0].style.background).toBe('#01579b');
    const keyboard = board.pages.find(page => page.name === 'keyboard')!;
    expect(keyboard).toMatchObject({columns: 2, rows: 2});
    expect(keyboard.tiles.map(tile => [word(tile), tile.x, tile.y, tile.interactions.click])).toStrictEqual([
      ['a', 0, 0, ['display']], ['b', 1, 0, ['display', 'speak']], ['Lettres', 0, 1, []], ['Menu', 1, 1, []],
    ]);
    // Le jeu, puis la date calculée et la case du menu qui ouvrait le jeu.
    expect(losses).toStrictEqual({pages: 1, tiles: 2});
  });

  it('images : empreinte, mots, et fond pour une icône recolorée en blanc', () => {
    const {board, wantedImages} = convert();
    expect(wantedImages.get(find(board.pages[0], 'Manger').id)).toStrictEqual({id: 'eat', ownerId: 'w1', name: 'manger', words: ['Manger', 'manger'], backdrop: null});
    expect(wantedImages.get(find(board.pages[0], 'Retour').id)).toMatchObject({id: 'arrow', ownerId: 'up', backdrop: '#424242'});
  });

  it('lit aussi les noms longs et les couleurs « r;g;b;a » des anciennes versions', () => {
    const {board} = convert(`<Component nodeType="LCConfigurationComponent" id="r"><Components><Component nodeType="StackComponent" id="s" displayed="g"><StackGrid>
      <Component nodeType="GridPartGridComponent" id="g" userName="Accueil"><Grid row="1" column="1">
        <Component nodeType="GridPartKeyComponent" id="k" row="0" column="0" rowSpan="1" columnSpan="1" textContent="oui">
          <KeyCompStyle backgroundColor="255;0;16;1.0"/><UseActionManager><UseActionsEvent><UseActions eventType="ACTIVATION">
          <UseAction nodeType="WriteLabelAction"/></UseActions></UseActionsEvent></UseActionManager>
        </Component></Grid></Component></StackGrid></Component></Components></Component>`, null);
    expect(board.pages).toHaveLength(1);
    expect(board.pages[0].tiles[0]).toMatchObject({forms: [{text: 'oui'}], style: {background: '#ff0010'}, interactions: {click: ['display']}});
  });

  it('refuse une configuration sans page', () => {
    expect(() => convert('<Cmp ntyp="LCConfigurationComponent" id="r"/>', null)).toThrow(expect.objectContaining({key: 'lifeCompanion.error.empty'}));
  });
});

describe('Import LifeCompanion', () => {
  let workspace: WorkspaceService;
  let service: LifeCompanionImportService;

  beforeEach(async () => {
    TestBed.configureTestingModule({providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}]});
    workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    service = TestBed.inject(LifeCompanionImportService);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  async function picture(): Promise<Blob> {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 20;
    return new Promise(resolve => canvas.toBlob(blob => resolve(blob!)));
  }
  const files = {'lifecompanion-configuration.xml': CONFIGURATION, 'lifecompanion-configuration-description.xml': DESCRIPTION, 'keylist/lifecompanion-keylist.xml': KEY_LIST};

  it('préfère le pictogramme installé, sinon l\'image de l\'archive, retouchée d\'abord', async () => {
    const pictograms = TestBed.inject(PictogramService);
    vi.spyOn(pictograms, 'findFiles').mockResolvedValue(new Map([['eat', {library: 'arasaac', path: 'eat.png', keyword: 'eat', score: 0}]]));
    vi.spyOn(pictograms, 'match').mockResolvedValue({words: new Map(), verbs: new Map()});
    const image = await picture();
    const draft = await service.read(await zip({
      ...files, 'keylist/images/eat.png': image, 'keylist/images/apple.png': image, 'images/arrow_up.png': image,
    }));
    const result = await service.add(draft);
    const board = workspace.boards().find(item => item.name === 'Essai')!;
    const images = board.pages.flatMap(page => page.tiles).filter(tile => tile.forms[0].image).map(tile => [tile.forms[0].text, tile.forms[0].image!.kind]);
    expect(new Set(images.map(item => item.join(' ')))).toStrictEqual(new Set(['Manger library', 'pomme media', 'Retour media']));
    expect(result.found).toBe(result.wanted);
    expect(board.metadata.libraries).toStrictEqual(['arasaac']);
    const media = await TestBed.inject(AugcomRepository).listMedia(workspace.profile()!.id);
    // Petit PNG gardé tel quel ; l'icône blanche a reçu un fond, donc plus de transparence.
    expect(media.map(record => [record.name, record.type]).sort()).toStrictEqual([['Retour', 'image/jpeg'], ['pomme', 'image/png']]);
  });

  it('sans image ni paquet : la grille est ajoutée avec le texte seul', async () => {
    vi.spyOn(TestBed.inject(PictogramService), 'findFiles').mockRejectedValue(new Error('absent'));
    const result = await service.add(await service.read(await zip(files)));
    expect(result.found).toBe(0);
    expect(workspace.boards()).toHaveLength(2);
  });

  it('refuse une autre archive ou un XML abîmé', async () => {
    await expect(service.read(await zip({'a.txt': 'a'}))).rejects.toMatchObject({key: 'lifeCompanion.error.notLifeCompanion'});
    await expect(service.read(await zip({'lifecompanion-configuration.xml': '<Cmp'}))).rejects.toMatchObject({key: 'lifeCompanion.error.damaged'});
  });
});
