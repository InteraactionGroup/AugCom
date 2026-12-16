import {ApplicationRef} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {Title} from '@angular/platform-browser';
import {provideRouter, Router, TitleStrategy} from '@angular/router';
import {App} from './app';
import {routes} from './app.routes';
import {AppTitleStrategy} from './core/a11y/app-title.strategy';
import {I18nService} from './core/i18n/i18n.service';
import {createId} from './core/model/ids';
import {APP_DB_NAME, AppDatabase} from './core/storage/app-database';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        {provide: TitleStrategy, useClass: AppTitleStrategy},
        // L'écran de communication charge les données : base temporaire, jamais AugComDB.
        {provide: APP_DB_NAME, useValue: `AugComDB-test-${createId()}`},
      ],
    });
  });

  afterEach(async () => {
    TestBed.inject(I18nService).setLanguage('fr');
    TestBed.tick();
    await TestBed.inject(AppDatabase).deleteForTests();
  });

  async function render(url: string) {
    const fixture = TestBed.createComponent(App);
    await TestBed.inject(Router).navigateByUrl(url);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('affiche la structure : lien d\'évitement, en-tête, navigation, contenu principal, pied de page', async () => {
    const el = await render('/donnees');
    expect(Array.from(el.querySelectorAll('header nav a')).map(a => a.getAttribute('href')))
      .toStrictEqual(['/', '/grilles', '/profils', '/reglages', '/donnees', '/aide']);
    expect(el.querySelector('header nav a[aria-current=page]')?.getAttribute('href')).toBe('/donnees');
    const skip = el.querySelector<HTMLAnchorElement>('a.skip-link');
    expect(skip?.getAttribute('href')).toBe('#main-content');
    expect(el.querySelector('header')).not.toBeNull();
    expect(el.querySelector('main#main-content')).not.toBeNull();
    expect(el.querySelector('footer')).not.toBeNull();
  });

  it('écran principal : communication en pleine hauteur, sans pied de page, titre du document', async () => {
    const el = await render('/');
    expect(el.querySelector('main app-communication')).not.toBeNull();
    expect(el.querySelector('main h1')).not.toBeNull();
    expect(el.querySelector('footer')).toBeNull();
    expect(TestBed.inject(Title).getTitle()).toBe('Grille en cours — AugCom');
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
    expect(buttons.map(b => b.getAttribute('aria-label'))).toStrictEqual(['Français', 'English']);
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toStrictEqual(['true', 'false']);

    buttons[1].click();
    await fixture.whenStable();
    expect(buttons.map(b => b.getAttribute('aria-pressed'))).toStrictEqual(['false', 'true']);
    expect(el.querySelector('a.skip-link')?.textContent?.trim()).toBe('Skip to main content');
    expect(TestBed.inject(Title).getTitle()).toBe('Current board — AugCom');
  });

  it('changer de page met le focus sur le titre h1 de la nouvelle page', async () => {
    const el = await render('/donnees');
    document.body.appendChild(el);
    await TestBed.inject(Router).navigateByUrl('/reglages');
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(document.activeElement?.tagName).toBe('H1');
    expect(document.activeElement?.textContent?.trim()).toBe('Réglages');
    el.remove();
  });

  it('un lien vers une section de la même page ne ramène pas le focus au titre h1', async () => {
    const el = await render('/donnees');
    document.body.appendChild(el);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/reglages');
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise(resolve => requestAnimationFrame(resolve));
    const button = document.createElement('button');
    el.appendChild(button);
    button.focus();
    await router.navigate(['/reglages'], {fragment: 'section'});
    await TestBed.inject(ApplicationRef).whenStable();
    await new Promise(resolve => requestAnimationFrame(resolve));
    expect(document.activeElement).toBe(button);
    el.remove();
  });

  it('le lien d\'évitement donne le focus au contenu principal', async () => {
    const el = await render('/');
    document.body.appendChild(el);
    el.querySelector<HTMLAnchorElement>('a.skip-link')!.click();
    expect(document.activeElement?.id).toBe('main-content');
    el.remove();
  });
});
