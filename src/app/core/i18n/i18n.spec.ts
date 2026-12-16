import {ChangeDetectionStrategy, Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {I18nService} from './i18n.service';
import {TranslatePipe} from './translate.pipe';
import {FR} from './locales/fr';
import {EN} from './locales/en';

/** Noms des paramètres `{nom}` d'un texte, triés. */
function placeholders(text: string): string[] {
  return (text.match(/\{\w+\}/g) ?? []).sort();
}

describe('I18nService', () => {
  let i18n: I18nService;

  beforeEach(() => {
    i18n = TestBed.inject(I18nService);
  });

  afterEach(() => {
    i18n.setLanguage('fr');
    TestBed.tick();
  });

  it('français par défaut', () => {
    expect(i18n.language()).toBe('fr');
    expect(i18n.t('title.settings')).toBe('Réglages');
  });

  it('setLanguage(\'en\') → textes anglais', () => {
    i18n.setLanguage('en');
    expect(i18n.language()).toBe('en');
    expect(i18n.t('title.settings')).toBe('Settings');
  });

  it('l\'attribut lang du document suit la langue', () => {
    i18n.setLanguage('en');
    TestBed.tick();
    expect(document.documentElement.getAttribute('lang')).toBe('en');
    i18n.setLanguage('fr');
    TestBed.tick();
    expect(document.documentElement.getAttribute('lang')).toBe('fr');
  });
});

describe('Dictionnaires de traduction', () => {
  const frKeys = Object.keys(FR).sort();
  const enKeys = Object.keys(EN).sort();

  it('le français et l\'anglais ont exactement les mêmes clés', () => {
    expect(enKeys).toStrictEqual(frKeys);
  });

  it('aucun texte vide', () => {
    const empty = frKeys.filter(key =>
      !FR[key as keyof typeof FR].trim() || !EN[key as keyof typeof EN].trim());
    expect(empty).toStrictEqual([]);
  });

  it('chaque traduction anglaise utilise les mêmes paramètres que le français', () => {
    const mismatches = frKeys.filter(key =>
      placeholders(FR[key as keyof typeof FR]).join() !== placeholders(EN[key as keyof typeof EN]).join());
    expect(mismatches).toStrictEqual([]);
  });
});

@Component({
  template: `<p class="t">{{ 'title.settings' | t }}</p>`,
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
}

describe('TranslatePipe', () => {
  it('suit le changement de langue, y compris dans un composant OnPush', async () => {
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.t')?.textContent).toBe('Réglages');

    TestBed.inject(I18nService).setLanguage('en');
    await fixture.whenStable();
    expect(el.querySelector('.t')?.textContent).toBe('Settings');

    TestBed.inject(I18nService).setLanguage('fr');
    await fixture.whenStable();
  });
});
