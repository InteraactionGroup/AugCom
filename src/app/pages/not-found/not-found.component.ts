import {ChangeDetectionStrategy, Component} from '@angular/core';
import {RouterLink} from '@angular/router';
import {TranslatePipe} from '../../core/i18n/translate.pipe';

/** Page affichée pour toute adresse inconnue, plutôt qu'une page blanche. */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="ac-page">
      <h1 tabindex="-1">{{ 'notFound.title' | t }}</h1>
      <p>{{ 'notFound.body' | t }}</p>
      <p><a routerLink="/">{{ 'common.backHome' | t }}</a></p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundComponent {
}
