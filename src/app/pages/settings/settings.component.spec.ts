import {TestBed} from '@angular/core/testing';
import {createId} from '../../core/model/ids';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {AugcomRepository} from '../../core/storage/augcom-repository';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {THEME_CACHE_KEY, ThemeService} from '../../core/theme/theme.service';
import {SettingsComponent} from './settings.component';

describe('Réglages et thème', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [{provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}],
    });
  });

  afterEach(async () => {
    document.documentElement.removeAttribute('data-theme');
    localStorage.removeItem(THEME_CACHE_KEY);
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  it('choisir un thème l\'applique au document, le mémorise pour le premier affichage et l\'enregistre', async () => {
    TestBed.inject(ThemeService);
    const fixture = TestBed.createComponent(SettingsComponent);
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    el.querySelector<HTMLInputElement>('[data-testid=theme] input[value=dark]')!.click();
    await fixture.whenStable();
    TestBed.tick();
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('dark');
    await workspace.flush();
    expect((await TestBed.inject(AugcomRepository).getSettings(workspace.profile()!.id)).display.theme).toBe('dark');

    el.querySelector<HTMLInputElement>('[data-testid=theme] input[value=system]')!.click();
    await fixture.whenStable();
    TestBed.tick();
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });

  it('les curseurs modifient les réglages et leur libellé affiche la valeur', async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;

    const volume = el.querySelector<HTMLInputElement>('#volume')!;
    volume.value = '40';
    volume.dispatchEvent(new Event('input'));
    const longPress = el.querySelector<HTMLInputElement>('#long-press')!;
    longPress.value = '1500';
    longPress.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(workspace.settings().speech.volume).toBe(0.4);
    expect(workspace.settings().selection.longPressMs).toBe(1500);
    expect(el.querySelector('label[for=volume]')?.textContent).toContain('Volume : 40 %');
  });
});
