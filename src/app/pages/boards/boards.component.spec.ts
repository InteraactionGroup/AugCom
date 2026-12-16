import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {createId} from '../../core/model/ids';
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
  });
});
