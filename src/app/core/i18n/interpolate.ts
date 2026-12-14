/** Valeurs insérées dans un texte traduit à la place de `{nom}` (`null`/`undefined` → texte vide). */
export type TranslationParams = Record<string, string | number | null | undefined>;

/** Remplace chaque `{nom}` de `text` par le paramètre de même nom (laissé tel quel s'il manque). */
export function interpolate(text: string, params: TranslationParams): string {
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name] ?? '') : match);
}
