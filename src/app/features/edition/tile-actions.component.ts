import {ChangeDetectionStrategy, Component, inject, input, output} from '@angular/core';
import {I18nService, TranslationKey} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {InteractionKind, INTERACTIONS, Interactions, TILE_ACTIONS, TileAction} from '../../core/model/board.model';

/**
 * Actions d'une case pour chaque geste (toucher, appui long, double toucher). Les actions
 * s'exécutent dans l'ordre enregistré : une action ajoutée se place à la fin.
 */
@Component({
  selector: 'app-tile-actions',
  imports: [TranslatePipe],
  template: `
    @for (kind of kinds; track kind) {
      <details class="ac-details" [attr.data-testid]="'actions-' + kind">
        <summary>{{ key('gesture', kind) | t }} : {{ summary(kind) }}</summary>
        <fieldset class="choices">
          <legend class="ac-sr-only">{{ key('gesture', kind) | t }}</legend>
          @for (action of actions; track action) {
            <label class="check">
              <input type="checkbox" [value]="action" [checked]="interactions()[kind].includes(action)"
                     (change)="toggle(kind, action, $any($event.target).checked)">
              {{ key('action', action) | t }}
            </label>
          }
        </fieldset>
      </details>
    }
  `,
  styleUrl: './edit-dialog.scss',
  styles: `
    .choices { display: flex; flex-direction: column; margin: 0; padding: 0 var(--ac-space-3); border: 0; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TileActionsComponent {
  private readonly i18n = inject(I18nService);

  readonly interactions = input.required<Interactions>();
  /** Gestes dont les actions diffèrent selon les cases (modification de plusieurs cases). */
  readonly mixed = input<readonly InteractionKind[]>([]);
  readonly changed = output<Interactions>();

  protected readonly kinds = INTERACTIONS;
  protected readonly actions = TILE_ACTIONS;

  protected key(prefix: 'gesture' | 'action', value: InteractionKind | TileAction): TranslationKey {
    return `tileActions.${prefix}.${value}` as TranslationKey;
  }

  /** Actions du geste, dans leur ordre d'exécution, visibles sans ouvrir la liste. */
  protected summary(kind: InteractionKind): string {
    if (this.mixed().includes(kind)) return this.i18n.t('tileActions.mixed');
    const names = this.interactions()[kind].map(action => this.i18n.t(this.key('action', action)));
    return names.length ? names.join(', ') : this.i18n.t('tileActions.none');
  }

  protected toggle(kind: InteractionKind, action: TileAction, on: boolean): void {
    const others = this.interactions()[kind].filter(item => item !== action);
    this.changed.emit({...this.interactions(), [kind]: on ? [...others, action] : others});
  }
}
