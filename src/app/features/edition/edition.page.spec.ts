import {signal} from '@angular/core';
import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {createId} from '../../core/model/ids';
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

  beforeEach(async () => {
    search = vi.fn().mockResolvedValue([{library: 'essai', path: 'chat.svg', keyword: 'chat', score: 0}]);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`},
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
    expect(el.querySelectorAll('app-edit-tile')).toHaveLength(5);
    expect(el.querySelectorAll('.empty')).toHaveLength(5);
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
    expect(stored!.pages[0].tiles).toHaveLength(6);
  });

  it('refuse un texte vide et une taille impossible', async () => {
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
    await click('edit-delete');
    expect(home().tiles).toStrictEqual(initial);
    await click(button('moi'));
    await click('edit-duplicate');
    expect(home().tiles).toHaveLength(6);
    await click('edit-delete');
    await click(button('fruits'));
    await click('edit-delete');
    expect(home().tiles).toHaveLength(4);
    expect(workspace.board()!.pages).toHaveLength(5);
    expect((document.activeElement as HTMLElement).dataset['areaId']).toBe('free-1-0');
    await click('edit-undo');
    await click('edit-undo');
    await click('edit-undo');
    expect(home().tiles).toStrictEqual(initial);
    expect(el.querySelector('[data-testid=edit-undo]')!.getAttribute('aria-disabled')).toBe('true');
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
