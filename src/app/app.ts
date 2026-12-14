import {ChangeDetectionStrategy, Component, inject} from '@angular/core';
import {RouterLink, RouterLinkActive, RouterOutlet} from '@angular/router';
import {I18nService, Language, LANGUAGES, TranslationKey} from './core/i18n/i18n.service';
import {TranslatePipe} from './core/i18n/translate.pipe';

/** Structure de l'application : lien d'évitement, en-tête, contenu, pied de page. */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslatePipe],
  templateUrl: './app.html',
  styleUrl: './app.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  protected readonly i18n = inject(I18nService);
  protected readonly languages = LANGUAGES;

  /** Nom de la langue, écrit dans cette langue (« Français », « English »). */
  protected languageKey(language: Language): TranslationKey {
    return `language.${language}`;
  }

  protected selectLanguage(language: Language): void {
    this.i18n.setLanguage(language);
  }
}
