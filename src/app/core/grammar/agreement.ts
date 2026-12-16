import {Grammar, PartOfSpeech, Tile, WordForm} from '../model/board.model';

/**
 * Accord et conjugaison : choix, parmi les formes enregistrées d'une case, de celle qui
 * convient à la suite de la phrase. Aucun mot n'est fabriqué : sans forme adaptée, la case
 * garde sa première forme.
 *
 * - Verbe : personne et nombre du dernier pronom ou nom ; infinitif après un autre verbe.
 * - Nom : nombre (et genre si possible) du déterminant qui le précède.
 * - Adjectif : genre et nombre du dernier nom ou pronom, ou du déterminant s'il est avant le nom.
 *
 * Une information absente d'une forme convient à tout (« facile » n'a pas de genre).
 */

/** Temps que l'on peut choisir en communiquant, et temps enregistrés qui y répondent, par préférence. */
export const TENSE_CHOICES = {
  present: ['present'],
  past: ['past', 'imperfect'],
  future: ['future'],
} as const satisfies Record<string, readonly string[]>;
export type TenseChoice = keyof typeof TENSE_CHOICES;

/** Ce que l'accord demande à un mot de la phrase. */
export interface Word {
  partOfSpeech: PartOfSpeech;
  grammar: Grammar;
}

interface Wanted extends Pick<Grammar, 'person' | 'number' | 'gender'> {
  tenses?: readonly string[];
  /** Le genre départage seulement : « le » devant « pomme » ne doit pas empêcher le bon nombre. */
  looseGender?: boolean;
}

const INFINITIVE = ['infinitive'];
const DETERMINERS: readonly PartOfSpeech[] = ['article', 'determiner', 'number'];

const isNoun = (word: Word) => word.partOfSpeech === 'noun' || word.partOfSpeech === 'properNoun';
const isDeterminer = (word: Word) => DETERMINERS.includes(word.partOfSpeech);

/** Forme de la case qui convient après `sentence`. */
export function agreedForm(tile: Pick<Tile, 'partOfSpeech' | 'forms'>, sentence: readonly Word[], tense: TenseChoice): WordForm {
  const wanted = tile.forms.length > 1 ? wantedGrammar(tile.partOfSpeech, sentence, tense) : null;
  let best = tile.forms[0];
  if (!wanted) return best;
  let bestScore = -1;
  for (const form of tile.forms) {
    const score = matchScore(form.grammar, wanted);
    if (score !== null && score > bestScore) {
      best = form;
      bestScore = score;
    }
  }
  return best;
}

/** Temps pour lesquels au moins un verbe a une forme. */
export function availableTenses(tiles: readonly Tile[]): TenseChoice[] {
  const found = new Set(tiles.filter(tile => tile.partOfSpeech === 'verb').flatMap(tile => tile.forms.map(form => tenseOf(form.grammar))));
  return (Object.keys(TENSE_CHOICES) as TenseChoice[]).filter(choice => TENSE_CHOICES[choice].some(tense => found.has(tense)));
}

function wantedGrammar(part: PartOfSpeech, sentence: readonly Word[], tense: TenseChoice): Wanted | null {
  switch (part) {
    case 'verb':
      return wantedByVerb(sentence, tense);
    case 'noun':
      return {...determinerBefore(sentence, sentence.length), looseGender: true};
    case 'adjective':
      return wantedByAdjective(sentence);
    default:
      return null;
  }
}

function wantedByVerb(sentence: readonly Word[], tense: TenseChoice): Wanted | null {
  for (let i = sentence.length - 1; i >= 0; i--) {
    const word = sentence[i];
    if (word.partOfSpeech === 'verb') return {tenses: INFINITIVE};
    if (word.partOfSpeech === 'pronoun') {
      const {person = 'third', number = 'singular'} = word.grammar;
      return {person, number, tenses: TENSE_CHOICES[tense]};
    }
    if (isNoun(word)) return {person: 'third', number: nounGrammar(sentence, i).number, tenses: TENSE_CHOICES[tense]};
  }
  return null;
}

function wantedByAdjective(sentence: readonly Word[]): Wanted | null {
  for (let i = sentence.length - 1; i >= 0; i--) {
    const word = sentence[i];
    if (isNoun(word)) return nounGrammar(sentence, i);
    if (word.partOfSpeech === 'pronoun') return {gender: word.grammar.gender, number: word.grammar.number};
    if (isDeterminer(word)) return determinerBefore(sentence, i + 1);
  }
  return null;
}

/** Genre et nombre d'un nom de la phrase, complétés par son déterminant ; singulier à défaut. */
function nounGrammar(sentence: readonly Word[], index: number): Wanted & Required<Pick<Grammar, 'number'>> {
  const {gender, number} = sentence[index].grammar;
  const determiner = determinerBefore(sentence, index);
  return {gender: gender ?? determiner.gender, number: number ?? determiner.number ?? 'singular'};
}

/** Genre et nombre donnés par les déterminants placés juste avant `index` (des adjectifs peuvent s'intercaler). */
function determinerBefore(sentence: readonly Word[], index: number): Pick<Grammar, 'gender' | 'number'> {
  const found: Pick<Grammar, 'gender' | 'number'> = {};
  for (let i = index - 1; i >= 0; i--) {
    const word = sentence[i];
    if (isDeterminer(word)) {
      found.gender ??= word.grammar.gender;
      found.number ??= word.grammar.number;
    } else if (word.partOfSpeech !== 'adjective' && word.partOfSpeech !== 'adverb') {
      break;
    }
  }
  return found;
}

/** Temps d'une forme ; une forme qui a une personne mais pas de temps est au présent. */
function tenseOf({tense, person}: Grammar): string | undefined {
  return tense ?? (person ? 'present' : undefined);
}

/** Nombre d'informations qui concordent, ou `null` si l'une d'elles contredit la demande. */
function matchScore(grammar: Grammar, wanted: Wanted): number | null {
  let score = 0;
  for (const key of ['person', 'number', 'gender'] as const) {
    if (!wanted[key] || !grammar[key]) continue;
    if (grammar[key] === wanted[key]) score++;
    else if (key !== 'gender' || !wanted.looseGender) return null;
  }
  const tense = tenseOf(grammar);
  if (wanted.tenses && tense) {
    const rank = wanted.tenses.indexOf(tense);
    if (rank < 0) return null;
    score += 1 - rank / 10;
  }
  return score;
}
