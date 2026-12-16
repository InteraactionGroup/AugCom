import {TestBed} from '@angular/core/testing';
import {provideRouter} from '@angular/router';
import {createId} from '../../core/model/ids';
import {APP_DB_NAME, AppDatabase} from '../../core/storage/app-database';
import {AugcomRepository} from '../../core/storage/augcom-repository';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {THEME_CACHE_KEY, ThemeService} from '../../core/theme/theme.service';
import {I18nService} from '../../core/i18n/i18n.service';
import {SpeechService} from '../../core/speech/speech.service';
import {SettingsComponent} from './settings.component';

describe('Réglages et thème', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SettingsComponent],
      providers: [provideRouter([]), {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`}],
    });
  });

  afterEach(async () => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-high-contrast');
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

    el.querySelector<HTMLInputElement>('[data-testid=theme] input[value=light]')!.click();
    await fixture.whenStable();
    TestBed.tick();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    el.querySelector<HTMLInputElement>('[data-testid=high-contrast]')!.click();
    await fixture.whenStable();
    TestBed.tick();
    expect(document.documentElement.hasAttribute('data-high-contrast')).toBe(true);
    expect(localStorage.getItem(THEME_CACHE_KEY)).toBe('light high');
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

  it('la voix se choisit pour la langue de l\'interface : chaque langue garde la sienne', async () => {
    const speech = TestBed.inject(SpeechService);
    const fixture = TestBed.createComponent(SettingsComponent);
    const workspace = TestBed.inject(WorkspaceService);
    const i18n = TestBed.inject(I18nService);
    await workspace.start();
    speech.voices.set([{uri: 'fr-1', name: 'Zoé', lang: 'fr-FR'}, {uri: 'en-1', name: 'Daniel', lang: 'en-GB'}]);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const options = () => [...el.querySelectorAll<HTMLOptionElement>('[data-testid=voice] option')].map(option => option.value);

    expect(el.querySelector('label[for=voice]')?.textContent?.trim()).toBe('Voix française');
    expect(options()).toStrictEqual(['', 'fr-1']);
    const select = el.querySelector<HTMLSelectElement>('[data-testid=voice]')!;
    select.value = 'fr-1';
    select.dispatchEvent(new Event('change'));

    i18n.setLanguage('en');
    await fixture.whenStable();
    expect(el.querySelector('label[for=voice]')?.textContent?.trim()).toBe('English voice');
    expect(options()).toStrictEqual(['', 'en-1']);
    expect(select.value).toBe('');
    expect(workspace.settings().speech.voices).toStrictEqual({fr: 'fr-1', en: null});

    speech.voices.set([{uri: 'fr-1', name: 'Zoé', lang: 'fr-FR'}]);
    await fixture.whenStable();
    expect(el.querySelector('[role=note]')?.textContent).toContain('No English voice');
    i18n.setLanguage('fr');
  });

  it('l\'accord automatique se désactive', async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    await fixture.whenStable();
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-testid=agreement]')!;
    expect(box.checked).toBe(true);
    box.click();
    expect(workspace.settings().grammar.agreement).toBe(false);
    await workspace.flush();
  });

  it('masquer le bouton de modification est enregistré ; l\'édition reste accessible depuis les réglages', async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLInputElement>('[data-testid=edit-button]')!.click();
    await workspace.flush();
    expect((await TestBed.inject(AugcomRepository).getSettings(workspace.profile()!.id)).editing).toStrictEqual({showButton: false});
    expect(el.querySelector('a[href="/edition"]')).not.toBeNull();
  });

  it('les nombres décimaux s\'écrivent à la façon de la langue', async () => {
    const fixture = TestBed.createComponent(SettingsComponent);
    const workspace = TestBed.inject(WorkspaceService);
    await workspace.start();
    workspace.updateSettings(settings => {
      settings.speech.rate = 1.5;
    });
    await fixture.whenStable();
    const label = () => fixture.nativeElement.querySelector('label[for=rate]')?.textContent ?? '';
    expect(label()).toContain('1,5');
    TestBed.inject(I18nService).setLanguage('en');
    await fixture.whenStable();
    expect(label()).toContain('1.5');
    TestBed.inject(I18nService).setLanguage('fr');
  });
});
