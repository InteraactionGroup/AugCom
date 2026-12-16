import {afterNextRender, ChangeDetectionStrategy, Component, DOCUMENT, inject, Injector} from '@angular/core';
import {takeUntilDestroyed, toSignal} from '@angular/core/rxjs-interop';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {filter, map} from 'rxjs';
import {I18nService, Language, LANGUAGES, TranslationKey} from './core/i18n/i18n.service';
import {LanguagePreferenceService} from './core/i18n/language-preference.service';
import {TranslatePipe} from './core/i18n/translate.pipe';
import {ThemeService} from './core/theme/theme.service';
import {IconComponent} from './shared/icon.component';

/**
 * Structure de l'application : lien d'évitement, en-tête, contenu, pied de page.
 * Une route marquée `data: {fullBleed: true}` (écran de communication) occupe toute la
 * hauteur de l'écran, sans marges ni pied de page.
 *
 * À chaque changement de page (sauf au chargement), le focus va au titre `h1` de la page :
 * le lecteur d'écran l'annonce et la tabulation repart du début du contenu.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe, IconComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'[class.app--full]': 'fullBleed()'},
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly theme = inject(ThemeService);
  protected readonly languages = LANGUAGES;
  private readonly router = inject(Router);
  private readonly languagePreference = inject(LanguagePreferenceService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly fullBleed = toSignal(this.router.events.pipe(
    filter(event => event instanceof NavigationEnd),
    map(() => {
      let route = this.router.routerState.snapshot.root;
      while (route.firstChild) route = route.firstChild;
      return route.data['fullBleed'] === true;
    }),
  ), {initialValue: false});

  constructor() {
    // Chemin précédent, sans l'ancre : un lien vers une section de la même page (sommaire de
    // l'aide) n'est pas un changement de page, la page gère elle-même le focus.
    let previousPath: string | null = null;
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(event => {
      const path = event.urlAfterRedirects.split('#')[0];
      const first = previousPath === null;
      const samePage = path === previousPath;
      previousPath = path;
      if (first || samePage) {
        return;
      }
      afterNextRender(() => this.document.querySelector<HTMLElement>('main h1')?.focus(), {injector: this.injector});
    });
  }

  /** Nom de la langue, écrit dans cette langue (« Français », « English »). */
  protected languageKey(language: Language): TranslationKey {
    return `language.${language}`;
  }

  protected selectLanguage(language: Language): void {
    this.languagePreference.choose(language);
  }
}
