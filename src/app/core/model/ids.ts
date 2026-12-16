/**
 * Nouvel identifiant unique (UUID v4) pour un profil, une grille, une page, une case ou un média.
 *
 * `crypto.randomUUID()` n'existe que dans un contexte sécurisé (https, localhost) : en
 * http simple, l'identifiant est construit à partir de `crypto.getRandomValues()`.
 */
export function createId(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Date courante au format ISO 8601, utilisée pour `createdAt`/`updatedAt`. */
export function nowIso(): string {
  return new Date().toISOString();
}
