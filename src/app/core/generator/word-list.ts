import {PAGE_LIMITS} from '../model/board-validation';

export interface GridSize {
  columns: number;
  rows: number;
}

/**
 * Mots d'un texte saisi ou collé : un par ligne, ou séparés par des virgules, des
 * points-virgules ou des tabulations (« pomme de terre » reste entier). Sur une seule ligne
 * sans séparateur, chaque mot compte : « je veux manger ». Les puces des listes sont retirées.
 */
export function parseWords(text: string): string[] {
  const trimmed = text.trim();
  const separator = /[\n\r,;\t]/.test(trimmed) ? /[\n\r,;\t]+/ : /\s+/;
  return trimmed.split(separator)
    .map(word => word.replace(/^\s*[-–•*]\s+/, '').replace(/\s+/g, ' ').trim())
    .filter(word => /[\p{L}\p{N}]/u.test(word));
}

/**
 * Quadrillage pour `count` cases. Un nombre `null` est calculé ; sans aucun des deux, la
 * grille est un peu plus large que haute, comme un écran. Renvoie `null` si les cases n'y
 * tiennent pas.
 */
export function gridSize(count: number, columns: number | null, rows: number | null): GridSize | null {
  if (count < 1) return null;
  const automatic = Math.min(count, PAGE_LIMITS.maxColumns, Math.ceil(Math.sqrt(count * 4 / 3)));
  const width = columns ?? (rows ? Math.ceil(count / rows) : automatic);
  const height = rows ?? Math.ceil(count / width);
  const valid = Number.isInteger(width) && Number.isInteger(height) && width >= 1 && height >= 1
    && width <= PAGE_LIMITS.maxColumns && height <= PAGE_LIMITS.maxRows && width * height >= count;
  return valid ? {columns: width, rows: height} : null;
}

const ARTICLES: Record<string, RegExp> = {
  fr: /^(?:(?:les?|la|une?|des|du)\s+|l['’]\s*)/i,
  en: /^(?:the|an?)\s+/i,
};

/**
 * Mots à essayer pour trouver une image, du plus au moins précis : tel quel, sans article,
 * puis au singulier (« les pommes » → « pommes » → « pomme »).
 */
export function imageWords(word: string, language: string): string[] {
  const bare = word.replace(ARTICLES[language] ?? /^$/, '');
  const singular = /[^s]s$/i.test(bare) || /(?:eau|eu)x$/i.test(bare) ? [bare.slice(0, -1)] : [];
  return [...new Set([word, bare, ...singular])].filter(Boolean);
}
