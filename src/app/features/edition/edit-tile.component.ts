import {ChangeDetectionStrategy, Component, computed, inject, input, output} from '@angular/core';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {Tile} from '../../core/model/board.model';
import {ProfileSettings} from '../../core/model/settings.model';

/** Une case dans l'écran d'édition : même aspect qu'en communication, un clic la choisit. */
@Component({
  selector: 'app-edit-tile',
  imports: [TranslatePipe],
  template: `
    <button type="button" class="tile" [class.tile--folder]="!!tile().targetPageId"
            [class.tile--hidden]="tile().hidden" [class.tile--selected]="selected()"
            [class]="'tile--image-' + display().imagePosition"
            [attr.data-area-id]="tile().id" [tabIndex]="focusable() ? 0 : -1" [attr.aria-pressed]="selected()"
            [style.background-color]="tile().style.background ?? display().tileBackground"
            [style.border-color]="tile().style.border ?? display().tileBorder"
            [style.color]="tile().style.text ?? display().tileText"
            [style.font-size.px]="display().fontSizePx" (click)="choose.emit()">
      @if (imageUrl(); as url) {
        <img class="tile__image" [src]="url" alt="" draggable="false" (error)="images.markFailed(url)">
      }
      <span class="tile__text">{{ tile().forms[0].text }}</span>
      @if (tile().targetPageId) {
        <span class="ac-sr-only">{{ 'comm.tile.folder' | t }}</span>
      }
      @if (tile().hidden) {
        <span class="tile__hidden">{{ 'edit.tile.hidden' | t }}</span>
      }
    </button>
  `,
  styleUrls: ['../communication/tile.component.scss', './edit-tile.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditTileComponent {
  protected readonly images = inject(ImageUrlService);

  readonly tile = input.required<Tile>();
  readonly settings = input.required<ProfileSettings>();
  readonly focusable = input(false);
  readonly selected = input(false);
  readonly choose = output<void>();

  protected readonly display = computed(() => this.settings().display);
  protected readonly imageUrl = computed(() => this.images.url(this.tile().forms[0].image));
}
