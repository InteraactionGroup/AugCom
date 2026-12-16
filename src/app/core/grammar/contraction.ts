import {Word} from './agreement';
import {SpokenWord, startsWithVowel} from './elision';

/**
 * Contractions et formes devant voyelle, après les élisions : « à » + « le » → « au »,
 * « de » + « les » → « des », « ce » + « arbre » → « cet », « ma » + « amie » → « mon »,
 * « vieux » + « homme » → « vieil ».
 */

type SentenceWord = SpokenWord & Word;

const CONTRACTIONS: Record<string, string> = {'à le': 'au', 'à les': 'aux', 'de le': 'du', 'de les': 'des'};
const BEFORE_VOWEL: Record<string, string> = {ce: 'cet', ma: 'mon', ta: 'ton', sa: 'son'};
/** Adjectifs : seulement devant un nom connu comme tel (« beau et grand », « vieux aussi » ne changent pas). */
const ADJECTIVES: Record<string, string> = {beau: 'bel', nouveau: 'nouvel', vieux: 'vieil', fou: 'fol', mou: 'mol'};
/** Mots outils et verbes qui suivent « ce » sans former un groupe : « ce à quoi », « ce ont été ». */
const NOT_A_NOUN = /^(à|a|ai|as|ont|avait|avaient|aura|en|y|et|ou|où|un|une|il|ils|elle|elles|on|est|était|étaient|aussi|avec|au|aux)$/;

const lastWord = (text: string) => /(^|\s)(\S+)$/.exec(text.trim())?.[2].toLowerCase() ?? '';
const firstWord = (text: string) => text.trim().toLowerCase().split(/\s/)[0];

/** Phrase contractée ; « à » et « le », seuls dans leur case, ne font plus qu'un mot. */
export function contract<T extends SentenceWord>(words: readonly T[]): T[] {
  const rest = [...words];
  const result: T[] = [];
  while (rest.length) {
    const word = rest.shift()!;
    const [next, after] = rest;
    if (!next) {
      result.push(word);
      continue;
    }
    const contraction = contractionOf(word, next, after);
    if (!contraction) {
      result.push(adapt(word, next));
      continue;
    }
    // « le parc » dans une seule case : « au », « parc ».
    const remaining = next.text.trim().replace(/^\S+\s*/, '');
    const custom = word.spoken !== word.text || next.spoken !== next.text;
    const text = replaceLast(word.text, contraction, next.text);
    if (remaining) {
      result.push({...word, text, spoken: custom ? word.spoken : text});
      rest[0] = {...next, text: remaining, spoken: custom ? next.spoken : remaining};
    } else {
      result.push({...word, text, spoken: custom ? `${word.spoken} ${next.spoken}` : text});
      rest.shift();
    }
  }
  return result;
}

function contractionOf(word: SentenceWord, next: SentenceWord, after: SentenceWord | undefined): string | null {
  const contraction = CONTRACTIONS[`${lastWord(word.text)} ${firstWord(next.text)}`];
  if (!contraction || next.partOfSpeech === 'pronoun' || next.partOfSpeech === 'verb') return null;
  if (/\s/.test(next.text.trim())) return contraction;
  // Seul, « le » attend la suite : « à le » + « voir » ne se contracte pas.
  return after && after.partOfSpeech !== 'verb' ? contraction : null;
}

function adapt<T extends SentenceWord>(word: T, next: T): T {
  const last = lastWord(word.text);
  if (!startsWithVowel(next.text)) return word;
  let form: string | undefined;
  if (Object.hasOwn(BEFORE_VOWEL, last)) {
    const part = next.partOfSpeech;
    if (['none', 'noun', 'properNoun', 'adjective'].includes(part) && !NOT_A_NOUN.test(firstWord(next.text))) form = BEFORE_VOWEL[last];
  } else if (Object.hasOwn(ADJECTIVES, last) && next.partOfSpeech === 'noun') {
    const plural = word.grammar.number === 'plural' || next.grammar.number === 'plural';
    if (!plural) form = ADJECTIVES[last];
  }
  if (!form) return word;
  const text = replaceLast(word.text, form, word.text);
  return {...word, text, spoken: word.spoken === word.text ? text : word.spoken};
}

/** Remplace le dernier mot de `text`, en reprenant ses majuscules ; `model` départage « À » : « Au » ou « AU ». */
function replaceLast(text: string, replacement: string, model: string): string {
  const trimmed = text.trim();
  const start = trimmed.slice(0, trimmed.length - lastWord(trimmed).length);
  const old = trimmed.slice(start.length);
  if (old[0] === old[0].toLowerCase()) return start + replacement;
  const capitals = model.trim().length > 1 && model.trim() === model.trim().toUpperCase();
  return start + (capitals ? replacement.toUpperCase() : replacement[0].toUpperCase() + replacement.slice(1));
}
