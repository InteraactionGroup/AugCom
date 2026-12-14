import {signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {PictogramCatalog} from '../../core/pictograms/pictogram-catalog';
import {PictogramPackState, PictogramService} from '../../core/pictograms/pictogram.service';
import {AboutComponent} from './about.component';

function fakeService(state: PictogramPackState, catalog: PictogramCatalog | null) {
  return {
    state: signal(state), catalog: signal(catalog), error: signal(null),
    load: vi.fn().mockResolvedValue(undefined),
    url: (path: string) => `/pictogrammes/${path}`,
    search: vi.fn().mockResolvedValue([{library: 'essai', path: 'soleil.svg', keyword: 'soleil', score: 0}]),
  };
}

const catalog: PictogramCatalog = {
  format: 'augcom-pictogrammes', version: 1, createdAt: '',
  libraries: [{
    id: 'essai', name: 'Essai', attribution: 'Pictogrammes : Auteur', license: {name: 'CC BY-NC-SA 4.0', url: 'https://example.org/licence'},
    url: 'https://example.org', languages: ['fr'], count: 1234, commercialUse: false,
  }],
};

describe('Page À propos', () => {
  it('sans paquet : explique comment installer les pictogrammes', async () => {
    TestBed.configureTestingModule({providers: [{provide: PictogramService, useValue: fakeService('missing', null)}]});
    const fixture = TestBed.createComponent(AboutComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('[data-testid=pictograms-missing]')?.textContent).toContain('pictogrammes');
    expect(el.querySelector('[data-testid=version]')?.textContent).toContain('2.0.0');
    expect(el.querySelector('[data-testid=picto-query]')).toBeNull();
  });

  it('paquet installé : licence, mention et usage non commercial affichés ; recherche', async () => {
    const service = fakeService('installed', catalog);
    TestBed.configureTestingModule({providers: [{provide: PictogramService, useValue: service}]});
    const fixture = TestBed.createComponent(AboutComponent);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const library = el.querySelector('[data-testid=libraries] li')!.textContent!;
    expect(library).toContain('Essai');
    expect(library).toMatch(/1\s234 pictogrammes/);
    expect(library).toContain('CC BY-NC-SA 4.0');
    expect(library).toContain('pas d\'usage commercial');
    expect(library).toContain('Pictogrammes : Auteur');

    const input = el.querySelector<HTMLInputElement>('[data-testid=picto-query]')!;
    input.value = 'soleil';
    input.dispatchEvent(new Event('input'));
    input.form!.requestSubmit();
    await fixture.whenStable();
    expect(service.search).toHaveBeenCalledWith('soleil', 'fr');
    expect(el.querySelector('[data-testid=picto-results] img')?.getAttribute('src')).toBe('/pictogrammes/essai/soleil.svg');
    expect(el.querySelector('.search__status')?.textContent?.trim()).toBe('1 résultat(s)');
  });
});
