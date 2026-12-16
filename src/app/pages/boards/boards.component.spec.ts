import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {createId} from '../../core/model/ids';
import {PictogramService} from '../../core/pictograms/pictogram.service';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {AugcomRepository} from '../../core/storage/augcom-repository';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {BoardsComponent} from './boards.component';

describe('Mes grilles', () => {
  let fixture: ComponentFixture<BoardsComponent>;
  let workspace: WorkspaceService;
  let repository: AugcomRepository;
  let navigate: ReturnType<typeof vi.spyOn>;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}],
    });
    workspace = TestBed.inject(WorkspaceService);
    repository = TestBed.inject(AugcomRepository);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await workspace.start();
    fixture = TestBed.createComponent(BoardsComponent);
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

  const cards = () => [...el.querySelectorAll<HTMLElement>('[data-testid=board-card]')];
  const names = () => cards().map(card => card.querySelector('h2')!.textContent);
  const message = () => el.querySelector('[data-testid=boards-message]')!.textContent;
  const stored = async () => (await repository.listBoards(workspace.profile()!.id)).map(board => board.name);
  const click = (testId: string, card = 0) =>
    (cards()[card].querySelector<HTMLElement>(`[data-testid=${testId}]`) ?? el.querySelector<HTMLElement>(`[data-testid=${testId}]`))!.click();
  function type(testId: string, value: string) {
    const input = el.querySelector<HTMLInputElement>(`[data-testid=${testId}]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  it('la seule grille ne peut pas être supprimée', async () => {
    expect(names()).toStrictEqual(['Grille d\'exemple']);
    expect(el.querySelector('[data-testid=board-delete]')).toBeNull();
    await expect(workspace.deleteBoard(workspace.board()!.id)).rejects.toMatchObject({key: 'error.lastBoard'});
  });

  it('exporte les mots dans un classeur', async () => {
    const create = vi.spyOn(URL, 'createObjectURL');
    const download = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    click('board-spreadsheet');
    await vi.waitFor(() => expect(message()).toContain('Fichier Grille d\'exemple.xlsx prêt.'));
    expect(download).toHaveBeenCalledOnce();
    expect(await (create.mock.calls[0][0] as Blob).text()).toContain('banane');
  });

  it('crée une grille vide, l\'ouvre et passe à sa modification', async () => {
    click('board-create');
    expect(workspace.boards()).toHaveLength(1);
    type('new-name', ' École ');
    click('board-create');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/edition'));
    expect(workspace.board()).toMatchObject({name: 'École', pages: [{name: 'Accueil', tiles: []}]});
    expect(await stored()).toStrictEqual(['Grille d\'exemple', 'École']);
    await workspace.flush();
    expect((await repository.getSettings(workspace.profile()!.id)).activeBoardId).toBe(workspace.board()!.id);
  });

  it('crée une grille à partir d\'une liste de mots', async () => {
    const match = {library: 'essai', path: 'soleil.svg', keyword: 'soleil', score: 0};
    vi.spyOn(TestBed.inject(PictogramService), 'match').mockResolvedValue({words: new Map([['soleil', match]]), verbs: new Map()});
    const create = () => el.querySelector('[data-testid=board-create]')!.getAttribute('aria-disabled');
    const resize = async (columns: string, rows: string) => {
      for (const [id, value] of [['#word-columns', columns], ['#word-rows', rows]]) {
        const input = el.querySelector<HTMLInputElement>(id)!;
        input.value = value;
        input.dispatchEvent(new Event('input'));
      }
      await fixture.whenStable();
    };
    type('new-name', 'Météo');
    el.querySelector<HTMLInputElement>('input[name=content][value=words]')!.click();
    await fixture.whenStable();
    expect(create()).toBe('true');
    type('word-list', 'soleil, pluie, vent fort');
    await fixture.whenStable();
    expect(el.querySelector('[data-testid=word-list-summary]')!.textContent).toContain('Nombre de cases : 3. Taille de la grille : 2 × 2.');
    expect(create()).toBe('false');

    await resize('2', '1');
    expect(el.querySelector('[data-testid=word-list-error]')!.textContent).toContain('3 mots');
    expect(create()).toBe('true');
    await resize('3', '');
    click('board-create');
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/edition', {state: {generated: {found: 1, total: 3}}}));
    expect(workspace.board()).toMatchObject({name: 'Météo', pages: [{columns: 3, rows: 1}]});
    expect(workspace.board()!.pages[0].tiles.map(tile => tile.forms[0].text)).toStrictEqual(['soleil', 'pluie', 'vent fort']);
    expect(await stored()).toStrictEqual(['Grille d\'exemple', 'Météo']);
  });

  it('renomme la grille ouverte, en gardant ses modifications en attente', async () => {
    workspace.updateBoard(board => {
      board.pages[0].name = 'Début';
    });
    click('board-rename');
    await fixture.whenStable();
    expect((document.activeElement as HTMLElement).dataset['testid']).toBe('rename-input');
    type('rename-input', 'Maison');
    await fixture.whenStable();
    click('rename-save');
    await vi.waitFor(() => expect(names()).toStrictEqual(['Maison']));
    const [board] = await repository.listBoards(workspace.profile()!.id);
    expect([board.name, board.pages[0].name]).toStrictEqual(['Maison', 'Début']);
    await vi.waitFor(() => expect((document.activeElement as HTMLElement).dataset['testid']).toBe('board-rename'));
  });

  it('duplique, ouvre la copie, puis supprime la grille ouverte après confirmation', async () => {
    const original = workspace.board()!.id;
    click('board-duplicate');
    await vi.waitFor(() => expect(names()).toStrictEqual(['Grille d\'exemple', 'Grille d\'exemple (copie)']));
    expect(workspace.board()!.id).toBe(original);
    await vi.waitFor(() => expect(message()).toContain('(copie)'));

    click('board-use', 1);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    const copy = workspace.board()!.id;
    expect(copy).not.toBe(original);
    // Modification en attente sur la grille supprimée : elle ne doit pas la faire réapparaître.
    workspace.updateBoard(board => {
      board.pages[0].name = 'Autre';
    });
    await fixture.whenStable();
    click('board-delete', 1);
    await fixture.whenStable();
    expect(await stored()).toHaveLength(2);
    click('delete-confirm', 1);
    await vi.waitFor(() => expect(names()).toStrictEqual(['Grille d\'exemple']));
    expect(workspace.board()!.id).toBe(original);
    await new Promise(resolve => setTimeout(resolve, 700));
    expect(await stored()).toStrictEqual(['Grille d\'exemple']);
  });

  it('changer de grille est refusé si les dernières modifications ne s\'enregistrent pas', async () => {
    const copy = await workspace.duplicateBoard(workspace.board()!.id, 'Copie');
    await fixture.whenStable();
    const open = workspace.board()!.id;
    const save = vi.spyOn(repository, 'saveBoard').mockRejectedValue(new Error('plein'));
    workspace.updateBoard(board => {
      board.pages[0].name = 'À garder';
    });
    await expect(workspace.selectBoard(copy.id)).rejects.toMatchObject({key: 'error.unsavedBoard'});
    expect(workspace.board()!.id).toBe(open);
    save.mockRestore();
    await workspace.selectBoard(copy.id);
    expect((await repository.getBoard(open))!.pages[0].name).toBe('À garder');
    // Choix enregistré au retour, sans délai : un rechargement immédiat rouvre la bonne grille.
    expect((await repository.getSettings(workspace.profile()!.id)).activeBoardId).toBe(copy.id);
  });
});
