import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {filter, map} from 'rxjs';
import {I18nService, Language, LANGUAGES, TranslationKey} from './core/i18n/i18n.service';
import {TranslatePipe} from './core/i18n/translate.pipe';

/**
 * Structure de l'application : lien d'évitement, en-tête, contenu, pied de page.
 * Une route marquée `data: {fullBleed: true}` (écran de communication) occupe toute la
 * hauteur de l'écran, sans marges ni pied de page.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'[class.app--full]': 'fullBleed()'},
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly languages = LANGUAGES;
  private readonly router = inject(Router);

  protected readonly fullBleed = toSignal(this.router.events.pipe(
    filter(event => event instanceof NavigationEnd),
    map(() => {
      let route = this.router.routerState.snapshot.root;
      while (route.firstChild) route = route.firstChild;
      return route.data['fullBleed'] === true;
    }),
  ), {initialValue: false});

  /** Nom de la langue, écrit dans cette langue (« Français », « English »). */
  protected languageKey(language: Language): TranslationKey {
    return `language.${language}`;
  }

  protected selectLanguage(language: Language): void {
    this.i18n.setLanguage(language);
  }
}
