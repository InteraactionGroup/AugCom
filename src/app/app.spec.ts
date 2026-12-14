import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {provideRouter, Router, TitleStrategy} from '@angular/router';
import {App} from './app';
import {routes} from './app.routes';
import {AppTitleStrategy} from './core/a11y/app-title.strategy';
import {I18nService} from './core/i18n/i18n.service';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {provide: TitleStrategy, useClass: AppTitleStrategy},
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(I18nService).setLanguage('fr');
    TestBed.tick();
  });

  async function render(url: string) {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('affiche la structure : lien d\'évitement, en-tête, contenu principal, pied de page', async () => {
    const el = await render('/');
    const skip = el.querySelector<HTMLAnchorElement>('a.skip-link');
    expect(skip?.getAttribute('href')).toBe('#main-content');
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('main#main-content')).not.toBeNull();
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('page d\'accueil : titre h1 et titre du document', async () => {
    const el = await render('/');
    expect(el.querySelector('main h1')?.textContent?.trim()).toBe('AugCom');
    expect(TestBed.inject(Title).getTitle()).toBe('Accueil — AugCom');
  });

  it('adresse inconnue : page introuvable avec un lien vers l\'accueil', async () => {
    const el = await render('/adresse-inconnue');
    expect(el.querySelector('main h1')?.textContent?.trim()).toBe('Page introuvable');
    expect(el.querySelector('main a[href="/"]')).not.toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Page introuvable — AugCom');
  });

  it('les boutons de langue changent l\'interface et indiquent la langue active', async () => {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const buttons = Array.from(el.querySelectorAll<HTMLButtonElement>('header [role=group] button'));
    expect(buttons.map(b => b.textContent?.trim())).toStrictEqual(['Français', 'English']);
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toStrictEqual(['true', 'false']);

    buttons[1].click();
    await fixture.whenStable();
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toStrictEqual(['false', 'true']);
    expect(el.querySelector('a.skip-link')?.textContent?.trim()).toBe('Skip to main content');
    expect(TestBed.inject(Title).getTitle()).toBe('Home — AugCom');
  });

  it('le lien d\'évitement donne le focus au contenu principal', async () => {
    const el = await render('/');
    document.body.appendChild(el);
    el.querySelector<HTMLAnchorElement>('a.skip-link')!.click();
    expect(document.activeElement?.id).toBe('main-content');
    el.remove();
  });
});
