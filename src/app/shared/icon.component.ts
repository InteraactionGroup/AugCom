import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';

/** Tracés des icônes (grille 24 × 24, trait de 2, couleur du texte). Dessinés pour AugCom. */
const ICONS = {
  speak: ['M4 9h4l5-4v14l-5-4H4z', 'M16.5 8.5a5 5 0 0 1 0 7', 'M19.5 5.5a9 9 0 0 1 0 13'],
  backspace: ['M9 5h11v14H9l-6-7z', 'M12 9l5 6', 'M17 9l-5 6'],
  clear: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v6', 'M14 11v6'],
  back: ['M20 12H5', 'M11 5l-7 7 7 7'],
  home: ['M3 11l9-8 9 8', 'M5 10v10h5v-6h4v6h5V10'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  mute: ['M4 9h4l5-4v14l-5-4H4z', 'M17 9l5 6', 'M22 9l-5 6'],
} as const;

export type IconName = keyof typeof ICONS;

/** Icône décorative : le nom accessible est porté par le bouton qui la contient. */
@Component({
  selector: 'app-icon',
  template: `
    <svg class="ac-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
         fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      @for (path of paths(); track path) {
        <path [attr.d]="path"/>
      }
    </svg>
  `,
  styles: `:host { display: inline-flex; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  protected readonly paths = computed(() => ICONS[this.name()]);
}
