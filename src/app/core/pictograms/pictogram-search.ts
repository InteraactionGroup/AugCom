import {PictogramEntry, PictogramIndex} from './pictogram-catalog';

/** Résultat de recherche : image et mot-clé qui a été trouvé. */
export interface PictogramMatch {
  library: string;
  path: string;
  /** Mot-clé le plus proche de la recherche. */
  keyword: string;
  /** 0 = identique ; plus le score est grand, moins le résultat est pertinent. */
  score: number;
}

/** Minuscules, sans accents ni ponctuation superflue : « Éléphant » → « elephant ». */
export function normalizeWord(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[_\s]+/g, ' ').trim();
}

/**
 * Distance d'édition bornée (Damerau-Levenshtein restreinte : insertion, suppression,
 * remplacement, inversion de deux lettres voisines). Au-delà de `max`, renvoie `max + 1`.
 */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let beforePrevious: number[] = [];
  let previous = Array.from({length: b.length + 1}, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let value = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, beforePrevious[j - 2] + 1);
      }
      current.push(value);
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    beforePrevious = previous;
    previous = current;
  }
  return previous[b.length];
}

/**
 * Score d'un mot-clé pour une recherche (déjà normalisés), ou `null` s'il ne correspond pas.
 * Ordre : identique (0), commence par la recherche (1), contient un mot qui commence par la
 * recherche (2), contient la recherche (3), faute de frappe légère (10 + distance).
 */
export function keywordScore(query: string, keyword: string): number | null {
  if (keyword === query) return 0;
  if (keyword.startsWith(query)) return 1 + (keyword.length - query.length) / 100;
  if (keyword.split(' ').some(word => word.startsWith(query))) return 2;
  if (query.length >= 3 && keyword.includes(query)) return 3;
  if (query.length >= 4) {
    const max = query.length >= 7 ? 2 : 1;
    const distance = editDistance(query, keyword, max);
    if (distance <= max) return 10 + distance;
  }
  return null;
}

/**
 * Rang d'un mot-clé pour son image (0 = le meilleur), ou `null` s'il est à ignorer. Des index
 * français sont traduits de l'anglais mot à mot : la lettre « A » y devient « une », et la
 * mangeoire (« manger » en anglais) y passerait avant l'image de « manger ».
 */
function keywordRank(entry: PictogramEntry, word: string, position: number, language: string): number | null {
  const english = language === 'en' ? undefined : entry.keywords['en']?.[0];
  if (!english) return position;
  const original = normalizeWord(english);
  if (original === word) return position + 0.5;
  return /^[a-z]$/.test(original) ? null : position;
}

/**
 * Pictogramme de chaque mot dont un mot-clé est identique (accents et majuscules ignorés) ;
 * un mot sans pictogramme est absent du résultat. À choisir entre plusieurs images : la
 * première bibliothèque, puis l'image dont c'est le mot-clé principal.
 */
export function matchWords(indexes: readonly PictogramIndex[], words: readonly string[], language: string): Map<string, PictogramMatch> {
  const wanted = new Set(words.map(normalizeWord));
  const found = new Map<string, PictogramMatch>();
  for (const index of indexes) {
    const inLibrary = new Map<string, {match: PictogramMatch; rank: number}>();
    for (const entry of index.entries) {
      (entry.keywords[language] ?? Object.values(entry.keywords).flat()).forEach((keyword, position) => {
        const word = normalizeWord(keyword);
        if (!wanted.has(word) || found.has(word)) return;
        const rank = keywordRank(entry, word, position, language);
        if (rank === null || (inLibrary.get(word)?.rank ?? Infinity) <= rank) return;
        inLibrary.set(word, {match: {library: index.library, path: entry.path, keyword, score: 0}, rank});
      });
    }
    inLibrary.forEach(({match}, word) => found.set(word, match));
  }
  const result = new Map<string, PictogramMatch>();
  for (const word of words) {
    const match = found.get(normalizeWord(word));
    if (match) result.set(word, match);
  }
  return result;
}

/** Image de chaque nom de fichier sans extension (les bibliothèques de LifeCompanion nomment leurs images par empreinte). */
export function matchFiles(indexes: readonly PictogramIndex[], names: readonly string[]): Map<string, PictogramMatch> {
  const wanted = new Set(names);
  const found = new Map<string, PictogramMatch>();
  for (const index of indexes) {
    for (const {path} of index.entries) {
      const name = path.replace(/^.*\//, '').replace(/\.[^.]*$/, '');
      if (wanted.has(name) && !found.has(name)) found.set(name, {library: index.library, path, keyword: name, score: 0});
    }
  }
  return found;
}

/**
 * Cherche `query` dans les mots-clés d'une langue de plusieurs index (la langue de
 * l'interface ; si une bibliothèque n'a pas cette langue, ses mots-clés de toutes les langues
 * sont utilisés). Renvoie au plus `limit` résultats, du plus au moins pertinent, une seule
 * fois par image.
 */
export function searchPictograms(indexes: readonly PictogramIndex[], query: string, language: string, limit = 60): PictogramMatch[] {
  const normalized = normalizeWord(query);
  if (!normalized) return [];
  const matches: PictogramMatch[] = [];
  for (const index of indexes) {
    for (const entry of index.entries) {
      const words = entry.keywords[language] ?? Object.values(entry.keywords).flat();
      let best: PictogramMatch | null = null;
      for (const word of words) {
        const score = keywordScore(normalized, normalizeWord(word));
        if (score !== null && (!best || score < best.score)) {
          best = {library: index.library, path: entry.path, keyword: word, score};
        }
      }
      if (best) matches.push(best);
    }
  }
  return matches
    .sort((a, b) => a.score - b.score || a.keyword.localeCompare(b.keyword) || a.library.localeCompare(b.library))
    .slice(0, limit);
}
