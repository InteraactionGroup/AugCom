import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {DictionaryService} from '../../core/grammar/dictionary.service';
import {createId} from '../../core/model/ids';
import {PersonalImageService} from '../../core/media/personal-image.service';
import {PictogramService} from '../../core/pictograms/pictogram.service';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {AugcomRepository} from '../../core/storage/augcom-repository';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {EditionPage} from './edition.page';

describe('Écran d\'édition', () => {
  let fixture: ComponentFixture<EditionPage>;
  let workspace: WorkspaceService;
  let el: HTMLElement;
  let search: ReturnType<typeof vi.fn>;
  let lookup: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    search = vi.fn().mockResolvedValue([{library: 'essai', path: 'chat.svg', keyword: 'chat', score: 0}]);
    lookup = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`},
        {provide: DictionaryService, useValue: {lookup}},
        {
          provide: PictogramService,
          useValue: {state: signal('installed'), catalog: signal(null), load: () => Promise.resolve(), search},
        },
      ],
    });
    workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    fixture = TestBed.createComponent(EditionPage);
    el = fixture.nativeElement;
    document.body.appendChild(el);
    await fixture.whenStable();
  });

  afterEach(async () => {
    await workspace.flush();
    fixture.destroy();
    el.remove();
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  const home = () => workspace.board()!.pages[0];
  const find = (word: string) => home().tiles.find(tile => tile.forms[0].text === word);
  const button = (word: string) => [...el.querySelectorAll<HTMLButtonElement>('app-edit-tile button')].find(b => b.textContent?.includes(word))!;
  const free = (x: number, y: number) => el.querySelector<HTMLButtonElement>(`[data-area-id=free-${x}-${y}]`)!;
  const status = () => el.querySelector('[data-testid=edit-status]')!.textContent;
  async function click(target: HTMLElement | string) {
    (typeof target === 'string' ? el.querySelector<HTMLElement>(`[data-testid=${target}]`)! : target).click();
    await fixture.whenStable();
  }
  async function type(selector: string, value: string) {
    const input = el.querySelector<HTMLInputElement>(selector)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('affiche les cases et les places libres, avec un seul arrêt de tabulation', () => {
    expect(el.querySelectorAll('app-edit-tile')).toHaveLength(6);
    expect(el.querySelectorAll('.empty')).toHaveLength(4);
    expect([...el.querySelectorAll<HTMLElement>('[data-area-id]')].filter(b => b.tabIndex === 0)).toHaveLength(1);
    expect(free(3, 0).getAttribute('aria-label')).toBe('Ajouter une case, ligne 1, colonne 4');
  });

  it('ajoute une case avec un pictogramme, l\'enregistre et y met le focus', async () => {
    await click(free(3, 0));
    expect(el.querySelector('dialog')!.open).toBe(true);
    expect(document.activeElement?.id).toBe('tile-text');
    await type('#tile-text', ' chat ');
    await click('picker-search');
    await fixture.whenStable();
    expect(search).toHaveBeenCalledWith(' chat ', 'fr', undefined, 24);
    await click(el.querySelector<HTMLElement>('[data-testid=picker-results] button')!);
    await click('tile-save');

    const tile = find('chat')!;
    expect([tile.x, tile.y]).toStrictEqual([3, 0]);
    expect(tile.forms[0].image).toStrictEqual({kind: 'library', library: 'essai', path: 'chat.svg'});
    expect(el.querySelector('dialog')).toBeNull();
    expect((document.activeElement as HTMLElement).dataset['areaId']).toBe(tile.id);
    expect(status()).toContain('« chat » ajoutée');

    await workspace.flush();
    const stored = await TestBed.inject(AugcomRepository).getBoard(workspace.board()!.id);
    expect(stored!.pages[0].tiles).toHaveLength(7);
  });

  it('refuse un texte vide et une taille impossible', async () => {
    // Libère la place sous « moi », occupée par le dossier « phrases ».
    workspace.updateBoard(board => {
      board.pages[0].tiles = board.pages[0].tiles.filter(tile => tile.forms[0].text !== 'phrases');
    });
    await fixture.whenStable();
    await click(button('moi'));
    await click('edit-modify');
    await type('#tile-text', '  ');
    await click('tile-save');
    expect(el.querySelector('#tile-text-error')).not.toBeNull();
    await type('#tile-text', 'je');
    await type('#tile-width', '2');
    expect(el.querySelector('[data-testid=size-error]')).not.toBeNull();
    await click('tile-save');
    expect(el.querySelector('dialog')!.open).toBe(true);
    expect(find('moi')).toBeDefined();
    await type('#tile-width', '1');
    await type('#tile-height', '2');
    await click('tile-save');
    expect(find('je')).toMatchObject({width: 1, height: 2});
  });

  it('modifie sans perdre les autres formes ni les interactions ; Annuler n\'applique rien', async () => {
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].forms.push({text: 'je', spokenText: null, image: null, grammar: {person: 'first'}});
    });
    await fixture.whenStable();
    const before = structuredClone(find('moi')!);
    await click(button('moi'));
    await click('edit-modify');
    await type('#tile-text', 'autre');
    await click('tile-cancel');
    expect(find('moi')).toStrictEqual(before);
    await click('edit-modify');
    await type('#tile-spoken', 'c\'est moi');
    await click('tile-save');
    expect(find('moi')).toStrictEqual({...before, forms: [{...before.forms[0], spokenText: 'c\'est moi'}, before.forms[1]]});
  });

  it('formes cherchées dans DBnary : choix appliqué à la case ; mot changé, échec et mot absent', async () => {
    const entry = {partOfSpeech: 'noun', forms: [{text: 'non', grammar: {number: 'singular'}}, {text: 'nons', grammar: {number: 'plural'}}]};
    lookup.mockResolvedValue([entry, {partOfSpeech: 'verb', forms: [{text: 'non', grammar: {}}]}]);
    const message = () => el.querySelector('[data-testid=lookup-status]')!.textContent;
    await click(button('non'));
    await click('edit-modify');
    expect(lookup).not.toHaveBeenCalled();
    await click('lookup');
    expect(lookup).toHaveBeenCalledWith('non', 'fr');
    expect(message()).toContain('conjugaisons');
    const choice = el.querySelector<HTMLElement>('[data-testid=lookup-results] button')!;
    expect(choice.textContent!.trim()).toBe('Nom : non, nons');
    await click(choice);
    expect(message()).toContain('Case complétée');

    // Les propositions d'un autre mot disparaissent, même si la réponse arrive après le changement.
    let answer!: (entries: unknown[]) => void;
    lookup.mockReturnValue(new Promise(resolve => (answer = resolve)));
    await click('lookup');
    await type('#tile-text', 'nom');
    answer([entry]);
    await fixture.whenStable();
    expect(el.querySelector('[data-testid=lookup-results]')).toBeNull();

    lookup.mockRejectedValue(new Error('hors ligne'));
    await click('lookup');
    expect(message()).toContain('ne répond pas');
    lookup.mockResolvedValue([]);
    await click('lookup');
    expect(message()).toContain('introuvable');
    await type('#tile-text', 'non');
    await click('tile-save');
    expect(find('non')).toMatchObject({partOfSpeech: 'noun', forms: [{text: 'non'}, {text: 'nons', grammar: {number: 'plural'}}]});
  });

  it('conjugue un verbe : proposé pour un infinitif, montré puis ajouté ; verbe inconnu signalé', async () => {
    await click(free(3, 0));
    await type('#tile-text', 'pomme');
    expect(el.querySelector('[data-testid=conjugate]')).toBeNull();
    await type('#tile-text', 'clore');
    await click('conjugate');
    expect(el.querySelector('[data-testid=conjugation-status]')!.textContent).toContain('ne sait pas conjuguer');
    expect(el.querySelector('[data-testid=conjugation-add]')).toBeNull();
    await type('#tile-text', 'danser');
    expect(el.querySelector('[data-testid=conjugation-status]')!.textContent!.trim()).toBe('');
    await click('conjugate');
    expect(el.querySelector('[data-testid=conjugation]')!.textContent).toContain('danse, danses, danse, dansons, dansez, dansent');
    await click('conjugation-add');
    await click('tile-save');
    const tile = find('danser')!;
    expect(tile.partOfSpeech).toBe('verb');
    expect(tile.forms).toHaveLength(19);
    expect(tile.forms[18]).toMatchObject({text: 'danseront', grammar: {person: 'third', number: 'plural', tense: 'future'}});
  });

  it('avertit d\'un contraste trop faible', async () => {
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].style = {background: '#ffffff', border: null, text: '#eeeeee'};
    });
    await fixture.whenStable();
    await click(button('moi'));
    await click('edit-modify');
    expect(el.querySelector('[data-testid=contrast]')!.textContent).toContain('contraste 1,1');
  });

  it('déplace en deux appuis : place libre, échange, refus ; Échap renonce', async () => {
    await click(button('moi'));
    await click('edit-move');
    expect(document.activeElement).toBe(button('moi'));
    await click(free(4, 1));
    expect(find('moi')).toMatchObject({x: 4, y: 1});
    await click('edit-move');
    await click(button('non'));
    expect(find('moi')).toMatchObject({x: 2, y: 1});
    expect(find('non')).toMatchObject({x: 4, y: 1});
    await click('edit-move');
    button('moi').dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    await fixture.whenStable();
    expect(el.querySelector('[data-testid=edit-move]')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('duplique, supprime, puis annule tout dans l\'ordre inverse', async () => {
    const initial = structuredClone(home().tiles);
    expect(el.querySelector('[data-testid=edit-delete]')).toBeNull();
    await click(button('moi'));
    await click('edit-duplicate');
    expect(home().tiles).toHaveLength(7);
    await click('edit-delete');
    await click(button('fruits'));
    await click('edit-delete');
    expect(home().tiles).toHaveLength(5);
    expect(workspace.board()!.pages).toHaveLength(6);
    expect((document.activeElement as HTMLElement).dataset['areaId']).toBe('free-1-0');
    await click('edit-undo');
    await click('edit-undo');
    await click('edit-undo');
    expect(home().tiles).toStrictEqual(initial);
    expect(el.querySelector('[data-testid=edit-undo]')!.getAttribute('aria-disabled')).toBe('true');
  });

  it('menu « Options » : ouvert par son bouton, fermé par Échap, un appui ailleurs ou un choix', async () => {
    const menu = el.querySelector<HTMLElement>('#page-menu')!;
    const opener = el.querySelector<HTMLElement>('[data-testid=page-menu]')!;
    expect(menu.hidden).toBe(true);
    await click(opener);
    expect([menu.hidden, opener.getAttribute('aria-expanded')]).toStrictEqual([false, 'true']);
    opener.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    await fixture.whenStable();
    expect(menu.hidden).toBe(true);
    expect(document.activeElement).toBe(opener);
    await click(opener);
    document.body.dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}));
    await fixture.whenStable();
    expect(menu.hidden).toBe(true);
    await click(opener);
    await click('page-settings');
    expect(menu.hidden).toBe(true);
    expect(el.querySelector('app-page-editor')).not.toBeNull();
  });

  it('réglages d\'une page : boutons − et +, sans descendre sous la place des cases', async () => {
    await click('page-settings');
    const [less, more] = [...el.querySelectorAll<HTMLElement>('app-page-editor .stepper')[0].querySelectorAll('button')];
    const columns = el.querySelector<HTMLInputElement>('#page-columns')!;
    await click(more);
    expect(columns.value).toBe('6');
    for (let i = 0; i < 6; i++) await click(less);
    expect(columns.value).toBe('3');
    expect(less.getAttribute('aria-disabled')).toBe('true');
    await click('page-save');
    expect(home().columns).toBe(3);
  });

  it('une case qui devient un dossier n\'ajoute plus son mot à la phrase, et inversement', async () => {
    const choose = async (value: string) => {
      const select = el.querySelector<HTMLSelectElement>('#tile-folder')!;
      select.value = value;
      select.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    const saved = () => home().tiles.find(item => item.forms[0].text === 'moi')!;
    await click(button('moi'));
    await click('edit-modify');
    await choose(workspace.board()!.pages[1].id);
    await click('tile-save');
    expect(saved().interactions.click).toStrictEqual([]);
    await click('edit-modify');
    await choose('');
    await click('tile-save');
    expect(saved()).toMatchObject({targetPageId: null, interactions: {click: ['display', 'speak']}});
  });

  it('crée une page, la règle, en fait l\'accueil ; nom vide et quadrillage trop petit refusés', async () => {
    await click('page-add');
    expect(document.activeElement?.id).toBe('page-name');
    await click('page-save');
    expect(el.querySelector('#page-name-error')).not.toBeNull();
    await type('#page-name', ' Jeux ');
    await type('#page-columns', '3');
    await click('page-save');
    const board = workspace.board()!;
    expect(board.pages).toHaveLength(7);
    expect(board.pages[6]).toMatchObject({name: 'Jeux', columns: 3, rows: 2, tiles: []});
    expect(el.querySelector('h1')!.textContent).toBe('Modifier la page Jeux');
    expect(document.activeElement).toBe(el.querySelector('h1'));

    await click('page-settings');
    expect(el.querySelector('[data-testid=page-folders]')!.textContent).toContain('Aucune case');
    await click('page-home');
    await click('page-save');
    expect(workspace.board()!.homePageId).toBe(board.pages[6].id);
    await click('edit-undo');
    expect(workspace.board()!.homePageId).toBe(board.pages[0].id);
    await click('edit-undo');
    expect(workspace.board()!.pages).toHaveLength(6);

    expect(el.querySelector('h1')!.textContent).toBe('Modifier la page Accueil');
    await click('page-settings');
    expect(el.querySelector('[data-testid=page-delete]')).toBeNull();
    for (const value of ['2', '41', '', '2.5']) {
      await type('#page-columns', value);
      await click('page-save');
      expect(el.querySelector('[data-testid=page-size-error]')).not.toBeNull();
    }
    await type('#page-columns', '3');
    await click('page-save');
    expect(home().columns).toBe(3);
  });

  it('supprime une page : ses dossiers deviennent des mots, et Annuler rétablit tout', async () => {
    const before = structuredClone(workspace.board()!.pages);
    const select = el.querySelector<HTMLSelectElement>('[data-testid=edit-page]')!;
    select.value = before[1].id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await click('page-settings');
    expect(el.querySelector('[data-testid=page-folders]')!.textContent).toContain(': 1.');
    await click('page-delete');
    expect(workspace.board()!.pages).toHaveLength(5);
    expect(find('fruits')!.targetPageId).toBeNull();
    expect(el.querySelector('h1')!.textContent).toBe('Modifier la page Accueil');
    await click('edit-undo');
    expect(workspace.board()!.pages).toStrictEqual(before);
    expect(el.querySelector('h1')!.textContent).toBe('Modifier la page Fruits');
  });

  it('une case peut créer la page qu\'elle ouvre, en une seule modification', async () => {
    await click(free(3, 0));
    await type('#tile-text', 'jeux');
    const folder = el.querySelector<HTMLSelectElement>('#tile-folder')!;
    folder.value = 'new';
    folder.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    await click('tile-save');
    const created = workspace.board()!.pages[6];
    expect(created).toMatchObject({name: 'jeux', columns: 5, rows: 2, tiles: []});
    expect(find('jeux')!.targetPageId).toBe(created.id);
    await click('edit-undo');
    expect(workspace.board()!.pages).toHaveLength(6);
    expect(find('jeux')).toBeUndefined();
  });

  /** Choisit une image de synthèse (PNG opaque) dans le champ de fichier de la fenêtre ouverte. */
  async function chooseImage(content?: string) {
    const canvas = document.createElement('canvas');
    canvas.getContext('2d')!.fillRect(0, 0, 300, 150);
    const picture = await new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!)));
    const transfer = new DataTransfer();
    transfer.items.add(new File([content ?? picture], 'IMG_1.png', {type: 'image/png'}));
    const input = el.querySelector<HTMLInputElement>('#image-file')!;
    input.files = transfer.files;
    input.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(el.querySelector('[data-testid=tile-image], [data-testid=image-error]')).not.toBeNull());
  }

  it('image personnelle : enregistrée avec la case seulement, puis proposée dans « Mes images »', async () => {
    const images = TestBed.inject(PersonalImageService);
    await click(free(3, 0));
    await chooseImage();
    await click('tile-cancel');
    expect(await images.list()).toStrictEqual([]);

    await click(free(3, 0));
    await type('#tile-text', 'papa');
    await chooseImage();
    await click('tile-save');
    await vi.waitFor(() => expect(find('papa')).toBeDefined());
    const [record] = await images.list();
    expect(record).toMatchObject({name: 'papa', type: 'image/jpeg'});
    expect(find('papa')!.forms[0].image).toStrictEqual({kind: 'media', mediaId: record.id});

    await click(free(4, 0));
    await vi.waitFor(() => expect(el.querySelector<HTMLDetailsElement>('app-personal-image-picker details')).not.toBeNull());
    el.querySelector<HTMLDetailsElement>('app-personal-image-picker details')!.open = true;
    await vi.waitFor(() => expect(el.querySelector('[data-testid=image-library] button')).not.toBeNull());
    await click(el.querySelector<HTMLElement>('[data-testid=image-library] button')!);
    await type('#tile-text', 'mon papa');
    await click('tile-save');
    expect(find('mon papa')!.forms[0].image).toStrictEqual({kind: 'media', mediaId: record.id});
    expect(await images.list()).toHaveLength(1);
  });

  it('image illisible ou impossible à enregistrer : message, case inchangée', async () => {
    await click(free(3, 0));
    await type('#tile-text', 'papa');
    await chooseImage('pas une image');
    expect(el.querySelector('[data-testid=image-error]')!.textContent).toContain('ne peut pas être lu');
    await chooseImage();
    await vi.waitFor(() => expect(el.querySelector('[data-testid=tile-image]')).not.toBeNull());
    vi.spyOn(TestBed.inject(PersonalImageService), 'save').mockRejectedValue(new Error('plein'));
    await click('tile-save');
    await vi.waitFor(() => expect(el.querySelector('[data-testid=image-save-error]')).not.toBeNull());
    expect(el.querySelector('dialog')!.open).toBe(true);
    expect(find('papa')).toBeUndefined();
  });

  async function select(selector: string, value: string) {
    const field = el.querySelector<HTMLSelectElement>(selector)!;
    field.value = value;
    field.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  }
  const formButtons = () => [...el.querySelectorAll<HTMLElement>('[data-testid=tile-forms] button[aria-pressed]')];

  it('couleurs : choisies dans une palette, dont le choix est commun à tous les champs', async () => {
    const field = (part: string) => el.querySelector<HTMLElement>(`[data-testid=color-${part}]`)!;
    const swatch = (part: string, color: string) => field(part).querySelector<HTMLInputElement>(`input[type=radio][value="${color}"]`)!;
    await click(button('moi'));
    await click('edit-modify');
    expect(field('background').querySelector('[role=radiogroup]')).toBeNull();
    await click(field('background').querySelector<HTMLElement>('input[type=checkbox]')!);
    // « 22 couleurs » : les emplacements vides de la v1 ne sont pas montrés.
    expect(field('background').querySelectorAll('input[type=radio]')).toHaveLength(22);
    expect(swatch('background', '#9A6324').getAttribute('aria-label')).toBe('marron, #9a6324');
    await select('[data-testid=color-background] select', '3');
    await click(swatch('background', '#fcff00'));
    expect(swatch('background', '#fcff00').checked).toBe(true);
    await click(field('text').querySelector<HTMLElement>('input[type=checkbox]')!);
    await click(swatch('text', '#004cff'));
    await click('tile-save');
    expect(find('moi')!.style).toStrictEqual({background: '#fcff00', border: null, text: '#004cff'});

    await click('page-settings');
    await click(field('page').querySelector<HTMLElement>('input[type=checkbox]')!);
    await click(swatch('page', '#ff8991'));
    await click('page-save');
    expect(home().background).toBe('#ff8991');
  });

  it('plusieurs cases : choix, modification commune, une seule annulation', async () => {
    const before = structuredClone(home().tiles);
    const color = (part: string, selector: string) => el.querySelector<HTMLInputElement>(`[data-testid=tiles-color-${part}] ${selector}`)!;
    await click(button('moi'));
    await click('edit-multiple');
    expect(button('moi').getAttribute('aria-pressed')).toBe('true');
    await click(button('vous'));
    expect(status()).toContain('Cases choisies : 2');
    for (const tool of ['edit-move', 'edit-duplicate']) {
      expect(el.querySelector(`[data-testid=${tool}]`)).toBeNull();
    }
    // Une place libre n'ouvre rien et ne perd pas le choix.
    await click(free(3, 0));
    expect(el.querySelector('dialog')).toBeNull();
    expect(status()).toContain('Cases choisies : 2');

    // Rien de touché : rien d'enregistré.
    await click('edit-modify');
    await click('tiles-save');
    expect(el.querySelector('[data-testid=edit-undo]')!.getAttribute('aria-disabled')).toBe('true');

    await click('edit-modify');
    await click(color('background', '[data-testid=change-color]'));
    await click(color('background', 'input[type=radio][value="#000075"]'));
    // Texte choisi aussi : la couleur par défaut dépend du thème (clair ou sombre) de la machine.
    await click(color('text', '[data-testid=change-color]'));
    await click(color('text', 'input[type=radio][value="#000000"]'));
    expect(el.querySelector('[data-testid=tiles-contrast]')!.textContent).toContain('moi, vous');
    await click(color('text', 'input[type=radio][value="#ffffff"]'));
    expect(el.querySelector('[data-testid=tiles-contrast]')).toBeNull();
    await select('#tiles-hidden', 'hide');
    await click('tiles-save');
    for (const word of ['moi', 'vous']) {
      const old = before.find(tile => tile.forms[0].text === word)!;
      expect(find(word)).toStrictEqual({...old, hidden: true, style: {...old.style, background: '#000075', text: '#ffffff'}});
    }
    expect(find('non')).toStrictEqual(before.find(tile => tile.forms[0].text === 'non'));
    expect(status()).toContain('Cases modifiées : 2');
    expect(button('vous').getAttribute('aria-pressed')).toBe('true');

    await click('edit-undo');
    expect(home().tiles).toStrictEqual(before);
    expect(el.querySelector('[data-testid=edit-multiple]')!.getAttribute('aria-pressed')).toBe('false');
  });

  it('plusieurs cases : seuls les gestes modifiés changent, même si les actions différaient', async () => {
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].interactions = {click: ['mute'], longPress: ['home'], doubleClick: []};
    });
    await fixture.whenStable();
    const before = structuredClone(home().tiles);
    await click('edit-multiple');
    await click('edit-select-all');
    expect(status()).toContain('Cases choisies : 6');
    await click('edit-modify');
    const gesture = (kind: string) => el.querySelector<HTMLElement>(`[data-testid=actions-${kind}]`)!;
    expect(gesture('click').querySelector('summary')!.textContent).toContain('différent selon les cases');
    expect(gesture('click').querySelectorAll(':checked')).toHaveLength(0);
    await click(gesture('click').querySelector<HTMLElement>('input[value=speak]')!);
    await click('tiles-save');
    expect(home().tiles).toStrictEqual(before.map(tile => ({...tile, interactions: {...tile.interactions, click: ['speak']}})));
  });

  it('plusieurs cases : suppression annulée d\'un coup ; Échap met fin au choix', async () => {
    const before = structuredClone(home().tiles);
    await click('edit-multiple');
    await click('edit-select-all');
    await click(button('non'));
    await click('edit-delete');
    expect(home().tiles.map(tile => tile.forms[0].text)).toStrictEqual(['non']);
    expect(status()).toContain('Cases supprimées : 5');
    await click('edit-undo');
    expect(home().tiles).toStrictEqual(before);

    await click('edit-multiple');
    await click('edit-select-all');
    button('moi').dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    await fixture.whenStable();
    expect(el.querySelectorAll('app-edit-tile [aria-pressed=true]')).toHaveLength(0);
    await click(button('moi'));
    await click(button('vous'));
    expect(el.querySelectorAll('app-edit-tile [aria-pressed=true]')).toHaveLength(1);
  });

  it('autres formes : ajout, grammaire, forme de la case, suppression', async () => {
    const image = find('moi')!.forms[0].image;
    await click(button('moi'));
    await click('edit-modify');
    expect(formButtons()).toHaveLength(0);
    await click('form-add');
    expect(formButtons()).toHaveLength(2);
    expect(document.activeElement?.id).toBe('tile-text');
    expect(el.querySelector<HTMLInputElement>('#tile-text')!.value).toBe('');
    await type('#tile-text', ' je ');
    await type('#tile-spoken', 'jeu');
    await select('#grammar-person', 'first');
    await select('#grammar-number', 'singular');
    await select('#grammar-number', '');
    await select('#part-of-speech', 'pronoun');
    await click('form-add');
    await click(formButtons()[0]);
    await click('tile-save');
    // Forme sans texte : la fenêtre reste ouverte et la montre.
    expect(formButtons()[2].getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('#tile-text-error')).not.toBeNull();
    await click('form-remove');
    expect(el.querySelector<HTMLInputElement>('#tile-text')!.value).toBe(' je ');
    await click('tile-save');
    expect(find('moi')).toMatchObject({partOfSpeech: 'pronoun'});
    expect(find('moi')!.forms).toStrictEqual([
      {text: 'moi', spokenText: null, image, grammar: {person: 'first', number: 'singular'}},
      {text: 'je', spokenText: 'jeu', image, grammar: {person: 'first'}},
    ]);

    await click('edit-modify');
    await click(formButtons()[1]);
    await click('form-default');
    await click('tile-save');
    expect(find('je')!.forms.map(form => form.text)).toStrictEqual(['je', 'moi']);
  });

  it('un temps inconnu (import) est gardé et proposé tel quel', async () => {
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].forms[0].grammar = {tense: 'aoriste'};
    });
    await fixture.whenStable();
    await click(button('moi'));
    await click('edit-modify');
    const field = el.querySelector<HTMLSelectElement>('#grammar-tense')!;
    expect([field.value, field.selectedOptions[0].text]).toStrictEqual(['aoriste', 'aoriste']);
    await click('tile-save');
    expect(find('moi')!.forms[0].grammar).toStrictEqual({tense: 'aoriste'});
  });

  it('actions par geste : modifiées dans l\'ordre, avec un avertissement si la case ne sert à rien', async () => {
    const action = (kind: string, name: string) => el.querySelector<HTMLInputElement>(`[data-testid=actions-${kind}] input[value=${name}]`)!;
    await click(button('moi'));
    await click('edit-modify');
    expect(el.querySelector('[data-testid=actions-click] summary')!.textContent).toContain('Ajouter à la phrase, Prononcer');
    await click(action('click', 'display'));
    await click(action('click', 'mute'));
    await click(action('click', 'display'));
    await click(action('doubleClick', 'home'));
    await click('form-add');
    await type('#tile-text', 'je');
    expect(el.querySelector('[data-testid=forms-unreachable]')).toBeNull();
    await click(action('longPress', 'showForms'));
    expect(el.querySelector('[data-testid=forms-unreachable]')).not.toBeNull();
    await click('tile-save');
    expect(find('moi')!.interactions).toStrictEqual({click: ['speak', 'mute', 'display'], longPress: [], doubleClick: ['home']});

    await click('edit-modify');
    for (const name of ['speak', 'mute', 'display']) await click(action('click', name));
    expect(el.querySelector('[data-testid=tile-inactive]')).toBeNull();
    await click(action('doubleClick', 'home'));
    expect(el.querySelector('[data-testid=tile-inactive]')).not.toBeNull();
  });

  it('passe à une autre page et montre les cases masquées', async () => {
    workspace.updateBoard(board => {
      board.pages[1].tiles[0].hidden = true;
    });
    const select = el.querySelector<HTMLSelectElement>('[data-testid=edit-page]')!;
    select.value = workspace.board()!.pages[1].id;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(el.querySelector('h1')!.textContent).toBe('Modifier la page Fruits');
    expect(button('banane').textContent).toContain('(masquée)');
  });
});
