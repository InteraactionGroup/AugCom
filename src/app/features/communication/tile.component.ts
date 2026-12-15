import {ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output} from '@angular/core';
import {TranslatePipe} from '../../core/i18n/translate.pipe';
import {ImageUrlService} from '../../core/media/image-url.service';
import {InteractionKind, Tile, WordForm} from '../../core/model/board.model';
import {ProfileSettings} from '../../core/model/settings.model';

/**
 * Une case de la grille de communication : un vrai bouton.
 *
 * Gestes (délais pris dans les réglages du profil) :
 * - clic, toucher, Entrée ou Espace → `click` (retardé du délai de double appui seulement
 *   si la case a des actions de double appui) ;
 * - appui maintenu → `longPress` (le menu contextuel du toucher long est alors bloqué) ;
 *   au clavier : Maj + Entrée ou la touche Menu ;
 * - deux appuis rapprochés → `doubleClick`.
 */
@Component({
  selector: 'app-tile',
  imports: [TranslatePipe],
  template: `
    <button type="button" class="tile" [class.tile--folder]="!!tile().targetPageId"
            [attr.data-tile-id]="tile().id" [tabIndex]="focusable() ? 0 : -1"
            [class]="'tile--image-' + display().imagePosition"
            [style.background-color]="tile().style.background ?? display().tileBackground"
            [style.border-color]="tile().style.border ?? display().tileBorder"
            [style.color]="tile().style.text ?? display().tileText"
            [style.font-size.px]="display().fontSizePx"
            (pointerdown)="pointerDown($event)" (pointerup)="cancelLongPress()" (pointerleave)="cancelLongPress()"
            (pointercancel)="cancelLongPress()" (contextmenu)="contextMenu($event)"
            (keydown)="keyDown($event)" (click)="click()">
      @if (showImage() && imageUrl(); as url) {
        <img class="tile__image" [src]="url" alt="" draggable="false" (error)="images.markFailed(url)">
      }
      <span class="tile__text" [class.ac-sr-only]="!showText()">{{ form().text }}</span>
      @if (tile().targetPageId) {
        <span class="ac-sr-only">{{ 'comm.tile.folder' | t }}</span>
      }
    </button>
  `,
  styleUrl: './tile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TileComponent {
  protected readonly images = inject(ImageUrlService);

  readonly tile = input.required<Tile>();
  /** Forme du mot à montrer : accordée à la phrase en cours. */
  readonly form = input.required<WordForm>();
  readonly settings = input.required<ProfileSettings>();
  /** Seule la case active de la grille est atteinte par Tab (tabindex mobile). */
  readonly focusable = input(false);
  readonly activate = output<InteractionKind>();

  protected readonly display = computed(() => this.settings().display);
  protected readonly imageUrl = computed(() => this.images.url(this.form().image));
  protected readonly showImage = computed(() => this.display().tileContent !== 'textOnly');
  /** Le texte reste lu par les lecteurs d'écran même en « image seule », ou s'il n'y a pas d'image. */
  protected readonly showText = computed(() => this.display().tileContent !== 'imageOnly' || !this.imageUrl());

  private longPressTimer: ReturnType<typeof setTimeout> | null = null;
  private longPressFired = false;
  private clickTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.cancelLongPress();
      if (this.clickTimer) clearTimeout(this.clickTimer);
    });
  }

  protected pointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.tile().interactions.longPress.length === 0) return;
    this.longPressFired = false;
    this.cancelLongPress();
    this.longPressTimer = setTimeout(() => {
      this.longPressTimer = null;
      this.longPressFired = true;
      this.activate.emit('longPress');
    }, this.settings().selection.longPressMs);
  }

  protected cancelLongPress(): void {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  protected contextMenu(event: Event): void {
    if (this.tile().interactions.longPress.length > 0) {
      event.preventDefault();
    }
  }

  protected keyDown(event: KeyboardEvent): void {
    if (event.key === 'ContextMenu' || (event.key === 'Enter' && event.shiftKey)) {
      event.preventDefault();
      this.activate.emit('longPress');
    }
  }

  protected click(): void {
    this.cancelLongPress();
    if (this.longPressFired) {
      // Le relâchement qui suit un appui long ne compte pas comme un clic.
      this.longPressFired = false;
      return;
    }
    if (this.tile().interactions.doubleClick.length === 0) {
      this.activate.emit('click');
      return;
    }
    if (this.clickTimer) {
      clearTimeout(this.clickTimer);
      this.clickTimer = null;
      this.activate.emit('doubleClick');
      return;
    }
    this.clickTimer = setTimeout(() => {
      this.clickTimer = null;
      this.activate.emit('click');
    }, this.settings().selection.doubleClickMs);
  }
}
