import {inject, Pipe, PipeTransform} from '@angular/core';
import {I18nService, TranslationKey, TranslationParams} from './i18n.service';

/**
 * `{{ 'settings.title' | t }}` : texte traduit dans la langue courante.
 *
 * Impur pour suivre le changement de langue, y compris dans les composants OnPush : la
 * lecture du signal de langue pendant le rendu inscrit le template comme dépendant.
 */
@Pipe({name: 't', pure: false})
export class TranslatePipe implements PipeTransform {
  private readonly i18n = inject(I18nService);

  transform(key: TranslationKey, params?: TranslationParams): string {
    return this.i18n.t(key, params);
  }
}
