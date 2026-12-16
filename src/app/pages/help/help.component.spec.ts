import {TestBed} from '@angular/core/testing';
import {provideRouter, Router} from '@angular/router';
import {I18nService} from '../../core/i18n/i18n.service';
import {GLOSSARY, HELP_SECTIONS} from './help-content';
import {HelpComponent} from './help.component';

describe('Aide', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideRouter([{path: 'aide', component: HelpComponent}])]});
  });

  afterEach(() => TestBed.inject(I18nService).setLanguage('fr'));

  async function render(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(HelpComponent);
    await fixture.whenStable();
    return fixture.nativeElement;
  }

  it('toutes les sections, le sommaire et le lexique sont affichés, sans clé non traduite', async () => {
    const el = await render();
    const ids = HELP_SECTIONS.map(section => section.id);
    expect([...el.querySelectorAll('section[id]')].map(section => section.id)).toStrictEqual([...ids, 'lexique']);
    expect([...el.querySelectorAll('.toc a')].map(link => link.getAttribute('href')?.split('#').pop()))
      .toStrictEqual([...ids, 'lexique']);
    expect(el.querySelectorAll('[data-testid=glossary] dt')).toHaveLength(GLOSSARY.length);
    expect(el.textContent).not.toMatch(/help\.[a-zA-Z]/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('les tableaux de touches ont une légende et des en-têtes de ligne et de colonne', async () => {
    const el = await render();
    for (const table of el.querySelectorAll('table')) {
      expect(table.querySelector('caption')?.textContent?.trim()).toBeTruthy();
      expect(table.querySelectorAll('thead th[scope=col]')).toHaveLength(2);
      expect(table.querySelectorAll('tbody th[scope=row]').length).toBe(table.querySelectorAll('tbody tr').length);
    }
  });

  it('en anglais', async () => {
    TestBed.inject(I18nService).setLanguage('en');
    const el = await render();
    expect(el.querySelector('h1')?.textContent?.trim()).toBe('Help');
    expect(el.querySelector('#lexique h2')?.textContent?.trim()).toBe('Glossary');
  });

  it('un lien du sommaire met le focus sur le titre de la section', async () => {
    const fixture = TestBed.createComponent(HelpComponent);
    document.body.appendChild(fixture.nativeElement);
    await TestBed.inject(Router).navigate(['/aide'], {fragment: 'clavier'});
    await fixture.whenStable();
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(document.activeElement?.id).toBe('clavier-title');
    fixture.nativeElement.remove();
  });
});
