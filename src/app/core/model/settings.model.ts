import {LANGUAGES, Language} from '../i18n/i18n.service';

/**
 * Réglages d'un profil, avec leurs valeurs par défaut et leur normalisation.
 *
 * Toute lecture (base, fichier importé) passe par {@link normalizeSettings} : une valeur
 * absente, d'un mauvais type ou hors limites est remplacée par sa valeur par défaut ou
 * ramenée dans ses limites. Des réglages abîmés ne bloquent donc jamais l'application.
 */

export const TILE_CONTENTS = ['imageAndText', 'imageOnly', 'textOnly'] as const;
export const IMAGE_POSITIONS = ['top', 'bottom', 'left', 'right'] as const;
/** Thème de l'interface : blanc ou noir, sans suivre le système (voir aussi `display.highContrast`). */
export const THEMES = ['light', 'dark'] as const;
export type Theme = typeof THEMES[number];

/** Une palette de couleurs proposée lors du choix d'une couleur. `null` = emplacement vide. */
export interface Palette {
  name: string;
  colors: (string | null)[];
}

export interface ProfileSettings {
  language: Language;
  /** Grille ouverte au lancement, ou `null` (première grille du profil). */
  activeBoardId: string | null;
  selection: {
    longPressMs: number;
    doubleClickMs: number;
  };
  speech: {
    /**
     * Voix choisie pour chaque langue (`voiceURI`), ou `null` pour la voix par défaut de la
     * langue. La synthèse parle la langue de l'interface, avec la voix choisie pour elle.
     */
    voices: Record<Language, string | null>;
    /** 0 à 1. */
    volume: number;
    /** 0,1 à 10 (1 = normal). */
    rate: number;
    /** 0 à 2 (1 = normal). */
    pitch: number;
  };
  display: {
    theme: Theme;
    /** Contraste renforcé (basse vision), en clair comme en sombre. */
    highContrast: boolean;
    tileContent: typeof TILE_CONTENTS[number];
    imagePosition: typeof IMAGE_POSITIONS[number];
    /** Taille du texte des cases, en pixels. */
    fontSizePx: number;
    /** Couleurs par défaut des cases ; `null` = couleurs du thème. */
    tileBackground: string | null;
    tileBorder: string | null;
    tileText: string | null;
  };
  editing: {
    /** Montrer le bouton de modification (crayon) sur l'écran de communication. */
    showButton: boolean;
  };
  grammar: {
    /** Accorder et conjuguer les cases selon la phrase en cours. */
    agreement: boolean;
  };
  palettes: Palette[];
}

/** Limites des réglages numériques (incluses). */
export const SETTINGS_LIMITS = {
  longPressMs: {min: 100, max: 15000},
  doubleClickMs: {min: 100, max: 2000},
  volume: {min: 0, max: 1},
  rate: {min: 0.1, max: 10},
  pitch: {min: 0, max: 2},
  fontSizePx: {min: 8, max: 96},
} as const;

/** Palettes proposées par défaut (reprises de la version 1). */
export const DEFAULT_PALETTES: readonly Palette[] = [
  {
    name: 'Greys', colors: ['#ffffff', '#eeeeee', '#dddddd', '#cccccc', '#bbbbbb', '#aaaaaa', '#999999', '#888888',
      '#777777', '#666666', '#555555', '#444444', '#333333', '#222222', '#111111', '#000000'],
  },
  {
    name: 'Rainbow', colors: ['#ff0000', '#ff7b00', '#ffff00', '#7bff00', '#00ff00', '#00ff7b', '#00ffff', '#007bff',
      '#0000ff', '#7b00ff', '#ff00ff', '#ff007b'],
  },
  {
    name: '22 magic colors', colors: ['#800000', '#9A6324', null, null, '#808000', '#469990', '#000075', null, null,
      '#000000', '#e6194B', '#f58231', '#ffe119', '#bfef45', '#3cb44b', '#42d4f4', '#4363d8', '#911eb4', '#f032e6',
      '#a9a9a9', '#fabebe', '#ffd8b1', null, '#fffac8', null, null, '#aaffc3', '#e6beff', null, '#ffffff'],
  },
  {name: 'Fitzgerald', colors: ['#000000', '#ffffff', '#004cff', '#009e20', '#fcff00', '#ff8104', '#ff8991', '#9323ff']},
  {
    name: 'Deuteranopia', colors: ['#005D9E', '#5893F1', '#91B0FF', '#8188B4', '#968075', '#A17B32', '#D09B00', '#FFD28F',
      '#FFDBA9', '#FFF5EA'],
  },
  {
    name: 'Protanopia', colors: ['#8F8121', '#B7A515', '#FDE101', '#FEEA87', '#EEDDAF', '#FFF6D7', '#9DAFF1', '#367DFB',
      '#014EA6', '#7483B8'],
  },
  {
    name: 'Trinatopia', colors: ['#FC1900', '#FE7A80', '#FFB7C2', '#FFF4FA', '#9CF2FF', '#00C5D5', '#01919A', '#005B60',
      '#56636B', '#AA656C'],
  },
];

/** Réglages d'un nouveau profil. */
export function defaultSettings(language: Language = 'fr'): ProfileSettings {
  return {
    language,
    activeBoardId: null,
    selection: {longPressMs: 1000, doubleClickMs: 300},
    speech: {voices: {fr: null, en: null}, volume: 1, rate: 1, pitch: 1},
    display: {
      theme: 'light',
      highContrast: false,
      tileContent: 'imageAndText',
      imagePosition: 'top',
      fontSizePx: 16,
      tileBackground: null,
      tileBorder: null,
      tileText: null,
    },
    editing: {showButton: true},
    grammar: {agreement: true},
    palettes: DEFAULT_PALETTES.map(palette => ({name: palette.name, colors: [...palette.colors]})),
  };
}

/** Réglages valides à partir d'une valeur quelconque (voir l'en-tête du fichier). */
export function normalizeSettings(value: unknown): ProfileSettings {
  const source = asRecord(value);
  const defaults = defaultSettings();
  const selection = asRecord(source['selection']);
  const speech = asRecord(source['speech']);
  const display = asRecord(source['display']);
  const editing = asRecord(source['editing']);
  const grammar = asRecord(source['grammar']);
  const limits = SETTINGS_LIMITS;

  return {
    language: oneOf(source['language'], LANGUAGES, defaults.language),
    activeBoardId: typeof source['activeBoardId'] === 'string' ? source['activeBoardId'] : null,
    selection: {
      longPressMs: clamp(selection['longPressMs'], limits.longPressMs, defaults.selection.longPressMs),
      doubleClickMs: clamp(selection['doubleClickMs'], limits.doubleClickMs, defaults.selection.doubleClickMs),
    },
    speech: {
      voices: normalizeVoices(speech['voices']),
      volume: clamp(speech['volume'], limits.volume, defaults.speech.volume),
      rate: clamp(speech['rate'], limits.rate, defaults.speech.rate),
      pitch: clamp(speech['pitch'], limits.pitch, defaults.speech.pitch),
    },
    display: {
      // Anciens choix : « contraste renforcé » était un thème noir ; « comme l'appareil » devient clair.
      theme: display['theme'] === 'contrast' ? 'dark' : oneOf(display['theme'], THEMES, defaults.display.theme),
      highContrast: display['theme'] === 'contrast' || display['highContrast'] === true,
      tileContent: oneOf(display['tileContent'], TILE_CONTENTS, defaults.display.tileContent),
      imagePosition: oneOf(display['imagePosition'], IMAGE_POSITIONS, defaults.display.imagePosition),
      fontSizePx: clamp(display['fontSizePx'], limits.fontSizePx, defaults.display.fontSizePx),
      tileBackground: isColor(display['tileBackground']) ? display['tileBackground'] : null,
      tileBorder: isColor(display['tileBorder']) ? display['tileBorder'] : null,
      tileText: isColor(display['tileText']) ? display['tileText'] : null,
    },
    editing: {
      showButton: typeof editing['showButton'] === 'boolean' ? editing['showButton'] : defaults.editing.showButton,
    },
    grammar: {
      agreement: typeof grammar['agreement'] === 'boolean' ? grammar['agreement'] : defaults.grammar.agreement,
    },
    palettes: normalizePalettes(source['palettes'], defaults.palettes),
  };
}

function normalizeVoices(value: unknown): Record<Language, string | null> {
  const source = asRecord(value);
  const voices = {} as Record<Language, string | null>;
  for (const language of LANGUAGES) {
    const uri = source[language];
    voices[language] = typeof uri === 'string' && uri ? uri : null;
  }
  return voices;
}

function normalizePalettes(value: unknown, fallback: Palette[]): Palette[] {
  if (!Array.isArray(value)) {
    return fallback;
  }
  return value
    .map(asRecord)
    .filter(palette => typeof palette['name'] === 'string' && Array.isArray(palette['colors']))
    .map(palette => ({
      name: palette['name'] as string,
      colors: (palette['colors'] as unknown[]).map(c => (isColor(c) ? c : null)),
    }));
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? value as T : fallback;
}

function clamp(value: unknown, limits: {min: number; max: number}, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.min(limits.max, Math.max(limits.min, value));
}

/** Couleur CSS acceptée : `#rgb`, `#rrggbb`, `#rrggbbaa` ou un nom de couleur simple. */
export function isColor(value: unknown): value is string {
  return typeof value === 'string' && /^(#[0-9a-f]{3}|#[0-9a-f]{6}|#[0-9a-f]{8}|[a-z]{3,20})$/i.test(value);
}
