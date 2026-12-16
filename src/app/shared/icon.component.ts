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
  edit: ['M4 20l1-5L16 4l4 4L9 19z', 'M13 7l4 4'],
  move: ['M12 3v18', 'M3 12h18', 'M9 6l3-3 3 3', 'M9 18l3 3 3-3', 'M6 9l-3 3 3 3', 'M18 9l3 3-3 3'],
  duplicate: ['M9 9h11v11H9z', 'M15 9V4H4v11h5'],
  undo: ['M9 14L4 9l5-5', 'M4 9h10a6 6 0 0 1 0 12h-3'],
  add: ['M12 5v14', 'M5 12h14'],
  settings: ['M4 7h9', 'M17 7h3', 'M15 5v4', 'M4 17h3', 'M11 17h9', 'M9 15v4'],
  addPage: ['M13 3H6v18h12V8z', 'M13 3v5h5', 'M12 11v6', 'M9 14h6'],
  selectMany: ['M4 4h7v7H4z', 'M13 13h7v7h-7z', 'M14 7l2 2 4-4', 'M4 17l2 2 4-4'],
  check: ['M5 13l4 4L19 7'],
  sun: ['M12 8a4 4 0 100 8 4 4 0 000-8', 'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'],
  moon: ['M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z'],
  down: ['M6 9l6 6 6-6'],
  minus: ['M5 12h14'],
  print: ['M7 8V3h10v5', 'M7 17H4V8h16v9h-3', 'M7 14h10v7H7z'],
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
