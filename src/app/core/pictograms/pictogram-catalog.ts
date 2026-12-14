/**
 * Paquet de pictogrammes : dossier `pictogrammes/` posé à côté de l'application (sur le
 * serveur, ou dans `public/` en développement), construit par
 * `scripts/pictogrammes/build-pack.mjs`.
 *
 * ```
 * pictogrammes/
 *   catalogue.json            ← ce fichier décrit le paquet (PictogramCatalog)
 *   LICENCES.md
 *   <bibliothèque>/index.json ← mots-clés de chaque image (PictogramIndex), chargé à la demande
 *   <bibliothèque>/<chemin>   ← images
 * ```
 */

export const PICTOGRAM_CATALOG_FORMAT = 'augcom-pictogrammes';
export const PICTOGRAM_CATALOG_VERSION = 1;

export interface PictogramLicense {
  /** Nom court (« CC BY-NC-SA 4.0 »). */
  name: string;
  url: string;
}

export interface PictogramLibrary {
  /** Nom du dossier ; c'est aussi `ImageRef.library` dans les grilles. */
  id: string;
  name: string;
  /** Texte d'attribution à afficher avec les pictogrammes (exigé par certaines licences). */
  attribution: string;
  license: PictogramLicense;
  /** Site de la bibliothèque. */
  url: string;
  /** Langues des mots-clés de l'index. */
  languages: string[];
  count: number;
  /** Peut-on utiliser ces pictogrammes à des fins commerciales ? (pour l'affichage) */
  commercialUse: boolean;
}

export interface PictogramCatalog {
  format: typeof PICTOGRAM_CATALOG_FORMAT;
  version: number;
  /** Date de construction du paquet (ISO 8601). */
  createdAt: string;
  libraries: PictogramLibrary[];
}

/** Une image de l'index : chemin dans la bibliothèque et mots-clés par langue. */
export interface PictogramEntry {
  path: string;
  keywords: Record<string, string[]>;
}

export interface PictogramIndex {
  library: string;
  entries: PictogramEntry[];
}

/** Catalogue refusé (fichier abîmé ou d'une version plus récente). */
export class PictogramCatalogError extends Error {
  constructor(readonly detail: string) {
    super(`catalogue de pictogrammes : ${detail}`);
    this.name = 'PictogramCatalogError';
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function str(value: unknown, path: string): string {
  if (typeof value !== 'string') throw new PictogramCatalogError(`${path} : texte attendu`);
  return value;
}

/** Chemin relatif sûr (pas de `..`, pas de chemin absolu ni d'adresse). */
export function isSafeRelativePath(path: string): boolean {
  return path.length > 0 && !path.startsWith('/') && !path.includes('\\') && !/^[a-z][a-z0-9+.-]*:/i.test(path)
    && path.split('/').every(part => part !== '' && part !== '.' && part !== '..');
}

/** Vérifie `catalogue.json`. */
export function parseCatalog(value: unknown): PictogramCatalog {
  const source = asRecord(value);
  if (!source || source['format'] !== PICTOGRAM_CATALOG_FORMAT) {
    throw new PictogramCatalogError('format inconnu');
  }
  const version = source['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new PictogramCatalogError('version invalide');
  }
  if (version > PICTOGRAM_CATALOG_VERSION) {
    throw new PictogramCatalogError(`version ${version} plus récente que celle de cette application`);
  }
  if (!Array.isArray(source['libraries'])) {
    throw new PictogramCatalogError('libraries : liste attendue');
  }
  const libraries = source['libraries'].map((item, i): PictogramLibrary => {
    const path = `libraries[${i}]`;
    const library = asRecord(item);
    if (!library) throw new PictogramCatalogError(`${path} : objet attendu`);
    const id = str(library['id'], `${path}.id`);
    if (!isSafeRelativePath(id) || id.includes('/')) throw new PictogramCatalogError(`${path}.id : nom de dossier attendu`);
    const license = asRecord(library['license']);
    if (!license) throw new PictogramCatalogError(`${path}.license : objet attendu`);
    const languages = library['languages'];
    if (!Array.isArray(languages) || !languages.every(language => typeof language === 'string')) {
      throw new PictogramCatalogError(`${path}.languages : liste de langues attendue`);
    }
    const count = library['count'];
    return {
      id,
      name: str(library['name'], `${path}.name`),
      attribution: str(library['attribution'], `${path}.attribution`),
      license: {name: str(license['name'], `${path}.license.name`), url: str(license['url'], `${path}.license.url`)},
      url: str(library['url'], `${path}.url`),
      languages: [...languages],
      count: typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : 0,
      commercialUse: library['commercialUse'] === true,
    };
  });
  return {
    format: PICTOGRAM_CATALOG_FORMAT,
    version,
    createdAt: typeof source['createdAt'] === 'string' ? source['createdAt'] : '',
    libraries,
  };
}

/** Vérifie l'index d'une bibliothèque ; les entrées mal formées sont ignorées. */
export function parseIndex(value: unknown, library: string): PictogramIndex {
  const source = asRecord(value);
  if (!source || !Array.isArray(source['entries'])) {
    throw new PictogramCatalogError(`${library}/index.json : entries attendu`);
  }
  const entries: PictogramEntry[] = [];
  for (const item of source['entries']) {
    const entry = asRecord(item);
    const keywords = asRecord(entry?.['keywords']);
    if (!entry || typeof entry['path'] !== 'string' || !isSafeRelativePath(entry['path']) || !keywords) continue;
    const clean: Record<string, string[]> = {};
    for (const [language, words] of Object.entries(keywords)) {
      if (Array.isArray(words)) clean[language] = words.filter((word): word is string => typeof word === 'string' && word.trim() !== '');
    }
    entries.push({path: entry['path'], keywords: clean});
  }
  return {library, entries};
}
