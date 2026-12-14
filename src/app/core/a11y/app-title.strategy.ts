import {effect, inject, Injectable} from '@angular/core';
import {Title} from '@angular/platform-browser';
import {RouterStateSnapshot, TitleStrategy} from '@angular/router';
import {I18nService, TranslationKey} from '../i18n/i18n.service';

/**
 * Titre du document : « <titre de la page> — AugCom », traduit.
 *
 * Chaque route déclare dans `title` une clé de traduction ; le titre est recalculé quand la
 * langue change, sans nouvelle navigation.
 */
@Injectable({providedIn: 'root'})
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly i18n = inject(I18nService);
  private currentKey: TranslationKey | undefined;

  constructor() {
    super();
    effect(() => {
      this.i18n.language();
      this.apply();
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.currentKey = this.buildTitle(snapshot) as TranslationKey | undefined;
    this.apply();
  }

  private apply(): void {
    const app = this.i18n.t('common.app');
    this.title.setTitle(this.currentKey ? `${this.i18n.t(this.currentKey)} — ${app}` : app);
  }
}
