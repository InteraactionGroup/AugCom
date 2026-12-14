import {ChangeDetectionStrategy, Component} from '@angular/core';
import {TranslatePipe} from '../../core/i18n/translate.pipe';

/** Page d'accueil (provisoire pendant le report des fonctions de la version 1). */
@Component({
  selector: 'app-home',
  imports: [TranslatePipe],
  template: `
    <h1 tabindex="-1">{{ 'home.title' | t }}</h1>
    <p class="lead">{{ 'home.lead' | t }}</p>
    <p class="notice" role="note">{{ 'home.building' | t }}</p>
  `,
  styles: `
    .lead { font-size: 1.25rem; }
    .notice {
      padding: var(--ac-space-3);
      border-inline-start: 4px solid var(--ac-color-accent);
      background: var(--ac-color-surface-alt);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomeComponent {
}
