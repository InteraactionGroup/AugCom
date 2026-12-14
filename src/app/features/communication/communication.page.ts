import {ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, viewChild} from '@angular/core';
import {RouterLink} from '@angular/router';
import {I18nService} from '../../core/i18n/i18n.service';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {InteractionKind, Tile} from '../../core/model/board.model';
import {WorkspaceService} from '../../core/storage/workspace.service';
import {IconComponent} from '../../shared/icon.component';
import {CommunicationState} from './communication.state';
import {SentenceBarComponent} from './sentence-bar.component';
import {TileComponent} from './tile.component';

/**
 * Écran de communication (écran principal, `#/`) : barre de phrase, navigation dans les
 * dossiers et grille de la page courante, qui occupe toute la hauteur disponible.
 */
@Component({
  selector: 'app-communication',
  imports: [TranslatePipe, RouterLink, IconComponent, SentenceBarComponent, TileComponent],
  providers: [CommunicationState],
  templateUrl: './communication.page.html',
  styleUrl: './communication.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {class: 'communication'},
})
export class CommunicationPage {
  protected readonly workspace = inject(WorkspaceService);
  protected readonly state = inject(CommunicationState);
  protected readonly images = inject(ImageUrlService);
  private readonly i18n = inject(I18nService);
  private readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('formsDialog');

  /** Cases visibles de la page (les cases masquées ne servent qu'en édition). */
  protected readonly tiles = computed(() => this.state.page()?.tiles.filter(tile => !tile.hidden) ?? []);

  constructor() {
    void this.workspace.start(this.i18n.language());
    // Fenêtre des autres formes : ouverte en modal (focus piégé, Échap pour fermer).
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      if (!dialog) return;
      if (this.state.formsTile()) {
        if (!dialog.open) dialog.showModal?.();
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  protected activate(tile: Tile, kind: InteractionKind): void {
    this.state.trigger(tile, kind);
  }

  protected tileArea(tile: Tile): string {
    return `${tile.y + 1} / ${tile.x + 1} / span ${tile.height} / span ${tile.width}`;
  }

  protected closeForms(): void {
    this.state.formsTile.set(null);
  }

  protected errorText(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}
