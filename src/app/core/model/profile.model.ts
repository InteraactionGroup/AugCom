/**
 * Profil d'un utilisateur d'AugCom sur cet appareil (aucun compte, aucun serveur).
 *
 * Chaque profil a ses grilles, ses médias et ses réglages. Il n'y a pas de profil
 * « spécial » : le profil créé au premier lancement s'enregistre comme les autres.
 */
export interface Profile {
  id: string;
  name: string;
  /** Photo du profil (média du profil), ou `null`. */
  avatarMediaId: string | null;
  /** Dates ISO 8601. */
  createdAt: string;
  updatedAt: string;
}

/** Média personnel (photo, image importée), stocké en `Blob` dans IndexedDB. */
export interface MediaRecord {
  id: string;
  profileId: string;
  /** Nom du fichier d'origine (affiché, et repris à l'export). */
  name: string;
  /** Type MIME (`image/png`…). */
  type: string;
  blob: Blob;
  createdAt: string;
}
