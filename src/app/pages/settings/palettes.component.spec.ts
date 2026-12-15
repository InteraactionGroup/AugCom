import {ComponentFixture, TestBed} from '@angular/core/testing';
import {createId} from '../../core/model/ids';
import {DEFAULT_PALETTES} from '../../core/model/settings.model';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {PalettesComponent} from './palettes.component';

describe('Palettes de couleurs', () => {
  let fixture: ComponentFixture<PalettesComponent>;
  let workspace: WorkspaceService;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}]});
    workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    fixture = TestBed.createComponent(PalettesComponent);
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

  const palettes = () => workspace.settings().palettes;
  const focused = () => (document.activeElement as HTMLElement).dataset['focus'];
  async function click(testId: string, index = 0) {
    el.querySelectorAll<HTMLElement>(`[data-testid=${testId}]`)[index].click();
    await fixture.whenStable();
  }
  async function type(selector: string, value: string, index = 0) {
    const input = el.querySelectorAll<HTMLInputElement>(selector)[index];
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  }

  it('crée une palette, refusée sans nom ni couleur', async () => {
    await click('palette-new');
    expect(focused()).toBe('name');
    await click('palette-save');
    expect(palettes()).toHaveLength(7);
    await type('#palette-name', ' École ');
    await type('.colors input', '#ff0000');
    await click('palette-add-color');
    expect(focused()).toBe('color-1');
    await type('.colors input', '#00ff00', 1);
    el.querySelectorAll<HTMLElement>('.colors button')[0].click();
    await fixture.whenStable();
    await click('palette-save');
    expect(palettes()[7]).toStrictEqual({name: 'École', colors: ['#00ff00']});
    expect(focused()).toBe('new');
    expect(el.querySelector('[data-testid=palette-status]')!.textContent).toContain('École');
  });

  it('une palette d\'origine modifiée garde son nom enregistré', async () => {
    expect(el.querySelector('h3')!.textContent).toBe('Gris');
    await click('palette-edit');
    await type('.colors input', '#abcdef');
    await click('palette-save');
    expect([palettes()[0].name, palettes()[0].colors[0], palettes()[0].colors.length]).toStrictEqual(['Greys', '#abcdef', 16]);
    expect(focused()).toBe('edit-0');
  });

  it('supprime après confirmation, puis rétablit les palettes d\'origine manquantes', async () => {
    expect(el.querySelector('[data-testid=palette-restore]')).toBeNull();
    await click('palette-delete');
    expect(focused()).toBe('cancel');
    expect(palettes()).toHaveLength(7);
    await click('palette-delete-confirm');
    expect(palettes().map(palette => palette.name)).not.toContain('Greys');
    await click('palette-restore');
    expect(palettes()).toHaveLength(7);
    expect(palettes()[6]).toStrictEqual(DEFAULT_PALETTES[0]);
    expect(el.querySelector('[data-testid=palette-restore]')).toBeNull();
  });
});
