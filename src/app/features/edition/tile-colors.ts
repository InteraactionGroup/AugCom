import {TileStyle} from '../../core/model/board.model';
import {ProfileSettings} from '../../core/model/settings.model';
import {contrastRatio} from '../../shared/color';

export type ColorPart = keyof TileStyle;
export const COLOR_PARTS: readonly ColorPart[] = ['background', 'border', 'text'];

/** Couleurs du thème, utilisées quand ni la case ni le profil n'en choisissent une. */
const THEME_COLORS: Record<ColorPart, string> = {
  background: '--ac-color-tile-bg',
  border: '--ac-color-tile-border',
  text: '--ac-color-tile-text',
};
const MIN_CONTRAST = 4.5;

/** Couleur affichée : celle de la case, sinon du profil, sinon du thème. */
export function effectiveColor(style: TileStyle, display: ProfileSettings['display'], part: ColorPart): string {
  const profile = {background: display.tileBackground, border: display.tileBorder, text: display.tileText}[part];
  return style[part] ?? profile ?? getComputedStyle(document.documentElement).getPropertyValue(THEME_COLORS[part]);
}

/** Contraste du texte sur le fond s'il est trop faible, sinon `null`. Les couleurs par défaut ne sont pas jugées. */
export function lowContrast(style: TileStyle, display: ProfileSettings['display']): number | null {
  if (!style.background && !style.text) return null;
  const ratio = contrastRatio(effectiveColor(style, display, 'background'), effectiveColor(style, display, 'text'));
  return ratio < MIN_CONTRAST ? ratio : null;
}
