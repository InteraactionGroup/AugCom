import {Injectable, signal} from '@angular/core';
import {I18nService, TranslationKey} from '../core/i18n/i18n.service';
import {DEFAULT_PALETTES, Palette} from '../core/model/settings.model';
import {describeColor} from './color';

/** Noms enregistrés des palettes d'origine (repris de la v1, « Trinatopia » compris) et leur traduction. */
const ORIGINAL_NAMES: Record<string, TranslationKey> = {
  'Greys': 'palette.greys',
  'Rainbow': 'palette.rainbow',
  '22 magic colors': 'palette.magic',
  'Fitzgerald': 'palette.fitzgerald',
  'Deuteranopia': 'palette.deuteranopia',
  'Protanopia': 'palette.protanopia',
  'Trinatopia': 'palette.tritanopia',
};

/** Palette montrée par les choix de couleur : la dernière utilisée, commune à tous les champs. */
@Injectable({providedIn: 'root'})
export class PaletteChoice {
  readonly index = signal(DEFAULT_PALETTES.findIndex(palette => palette.name === '22 magic colors'));
}

/** Nom affiché : traduit pour une palette d'origine, sinon celui donné par l'utilisateur. */
export function paletteName(i18n: I18nService, name: string): string {
  return Object.hasOwn(ORIGINAL_NAMES, name) ? i18n.t(ORIGINAL_NAMES[name]) : name;
}

/** Couleurs d'une palette, sans les emplacements vides de la v1. */
export function paletteColors(palette: Palette): string[] {
  return palette.colors.filter(color => color !== null);
}

/** Nom d'une couleur pour les lecteurs d'écran : « vert clair, #bfef45 ». */
export function colorLabel(i18n: I18nService, color: string): string {
  const {name, tone} = describeColor(color);
  const text = i18n.t(`color.${name}`);
  return `${tone ? i18n.t(`color.tone.${tone}`, {color: text}) : text}, ${color.toLowerCase()}`;
}
