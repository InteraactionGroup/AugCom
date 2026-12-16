import {ComponentFixture, TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {RouterTestingHarness} from '@angular/router/testing';
import {createId} from '../../core/model/ids';
import {createEmptyBoard} from '../../core/model/starter-board';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {sheetLayout, tileFontSize} from './print-layout';
import {PrintComponent} from './print.component';

describe('Mise en page de l\'impression', () => {
  const page = {columns: 5, rows: 5, gap: 5};

  it('la grille occupe la feuille moins les marges, le nom et le bas de page', () => {
    expect(sheetLayout(page, 'A4', 'landscape', true)).toMatchObject({width: 297, height: 210, gridWidth: 281, gridHeight: 178});
    expect(sheetLayout(page, 'A4', 'portrait', false)).toMatchObject({width: 210, height: 297, gridWidth: 194, gridHeight: 274});
    expect(sheetLayout({gap: 100}, 'A3', 'landscape', true).gap).toBe(4);
  });

  it('le texte garde une taille commune et ne rétrécit que s\'il ne tient pas', () => {
    const layout = sheetLayout(page, 'A4', 'landscape', true);
    const size = (text: string, width = 1) => tileFontSize(text, {width, height: 1}, page, layout, 'top');
    expect(size('moi')).toBe(size('pomme'));
    expect(size('anticonstitutionnellement')).toBeLessThan(size('moi'));
    expect(size('anticonstitutionnellement', 3)).toBe(size('moi'));
    expect(size('x'.repeat(500))).toBe(2);
    // Image à côté du texte : il reste la moitié de la largeur.
    expect(size('xylophones')).toBe(size('moi'));
    expect(tileFontSize('xylophones', {width: 1, height: 1}, page, layout, 'left')).toBeLessThan(size('moi'));
  });
});

describe('Page d\'impression', () => {
  let workspace: WorkspaceService;
  let harness: RouterTestingHarness;
  let fixture: ComponentFixture<unknown>;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{path: 'impression', component: PrintComponent}]),
        {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`},
      ],
    });
    workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    harness = await RouterTestingHarness.create('/impression');
    fixture = harness.fixture;
    el = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(async () => {
    await workspace.flush();
    fixture.destroy();
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  const sheets = () => [...el.querySelectorAll<HTMLElement>('.sheet')];
  const names = () => sheets().map(sheet => sheet.querySelector('.sheet__name')?.textContent);
  const pageRule = () => [...document.head.querySelectorAll('style')].map(style => style.textContent).find(text => text?.startsWith('@page'));
  async function click(selector: string) {
    el.querySelector<HTMLElement>(selector)!.click();
    await fixture.whenStable();
  }

  it('une feuille par page ; les dossiers renvoient à la bonne feuille, même quand une page est retirée', async () => {
    expect(names()).toStrictEqual(['Accueil', 'Fruits', 'Lieux', 'Dedans', 'Dehors', 'Phrases']);
    const targets = () => [...sheets()[0].querySelectorAll('.tile__target')].map(item => item.textContent);
    expect(targets()).toStrictEqual(['p. 2', 'p. 3', 'p. 6']);
    el.querySelectorAll<HTMLElement>('[data-testid=print-page]')[1].click();
    await fixture.whenStable();
    expect(names()).not.toContain('Fruits');
    expect(targets()).toStrictEqual(['p. 2', 'p. 5']);
  });

  it('sans les cases masquées ; grille choisie par l\'adresse', async () => {
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].hidden = true;
    });
    await fixture.whenStable();
    expect(sheets()[0].querySelectorAll('.tile')).toHaveLength(5);
    const other = await workspace.addBoard({...createEmptyBoard(workspace.profile()!.id, 'fr'), name: 'École'});
    await TestBed.inject(Router).navigateByUrl(`/impression?grille=${other.id}`);
    await fixture.whenStable();
    expect(sheets()).toHaveLength(1);
    expect(el.querySelector('.ac-lead')!.textContent).toContain('École');
  });

  it('papier, noms et couleurs ; la règle @page disparaît avec la page', async () => {
    expect(pageRule()).toBe('@page { size: A4 landscape; margin: 0; }');
    await click('input[value=portrait]');
    await click('input[value=A3]');
    expect(pageRule()).toBe('@page { size: A3 portrait; margin: 0; }');
    await click('[data-testid=print-names]');
    expect(el.querySelector('.sheet__name')).toBeNull();
    workspace.updateBoard(board => {
      board.pages[0].tiles[0].style.background = '#ff0000';
    });
    await fixture.whenStable();
    const tile = () => sheets()[0].querySelector<HTMLElement>('.tile')!;
    expect(tile().style.backgroundColor).toBe('rgb(255, 0, 0)');
    await click('[data-testid=print-colors]');
    expect(tile().style.backgroundColor).toBe('');
    fixture.destroy();
    expect(pageRule()).toBeUndefined();
  });

  it('imprime ; sans page choisie, rien ne s\'imprime', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    try {
      await click('[data-testid=print]');
      await vi.waitFor(() => expect(print).toHaveBeenCalledTimes(1));
      await fixture.whenStable();
      await click('[data-testid=print-none]');
      expect(sheets()).toHaveLength(0);
      const button = el.querySelector('[data-testid=print]')!;
      expect(button.getAttribute('aria-disabled')).toBe('true');
      await click('[data-testid=print]');
      await new Promise(resolve => setTimeout(resolve, 50));
      expect(print).toHaveBeenCalledTimes(1);
      await click('[data-testid=print-all]');
      expect(sheets()).toHaveLength(6);
    } finally {
      print.mockRestore();
    }
  });
});
