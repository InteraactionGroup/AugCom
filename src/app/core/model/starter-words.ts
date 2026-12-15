import {Language} from '../i18n/i18n.service';
import {Grammar, PartOfSpeech} from './board.model';

/** Un mot de la page « Phrases » de la grille d'exemple, avec ses formes (la première est affichée). */
export interface StarterWord {
  part: PartOfSpeech;
  /** Pictogramme Mulberry, ou `null` (mots grammaticaux : texte seul). */
  image: string | null;
  forms: {text: string; grammar: Grammar}[];
}

/** je, tu, il, nous, vous, ils. */
const SIX_PERSONS: Grammar[] = (['singular', 'plural'] as const)
  .flatMap(number => (['first', 'second', 'third'] as const).map(person => ({person, number})));

function word(part: PartOfSpeech, text: string, grammar: Grammar = {}, image: string | null = null): StarterWord {
  return {part, image, forms: [{text, grammar}]};
}

/** Verbe français : six formes par temps, séparées par des espaces (`-` : forme absente). */
function verbe(infinitive: string, image: string | null, tenses: {present: string; imperfect: string; future: string}): StarterWord {
  const conjugated = Object.entries(tenses).flatMap(([tense, forms]) => forms.split(' ')
    .map((text, i) => ({text, grammar: {...SIX_PERSONS[i], tense}}))
    .filter(form => form.text !== '-'));
  return {part: 'verb', image, forms: [{text: infinitive, grammar: {tense: 'infinitive'}}, ...conjugated]};
}

function verb(base: string, third: string, past: string, image: string): StarterWord {
  return {
    part: 'verb', image, forms: [
      {text: base, grammar: {tense: 'present'}},
      {text: third, grammar: {person: 'third', number: 'singular', tense: 'present'}},
      {text: `to ${base}`, grammar: {tense: 'infinitive'}},
      {text: past, grammar: {tense: 'past'}},
      {text: `will ${base}`, grammar: {tense: 'future'}},
    ],
  };
}

function noun(singular: string, plural: string, image: string, gender?: Grammar['gender']): StarterWord {
  const common: Grammar = gender ? {gender} : {};
  return {
    part: 'noun', image,
    forms: [{text: singular, grammar: {...common, number: 'singular'}}, {text: plural, grammar: {...common, number: 'plural'}}],
  };
}

/** Adjectif français régulier : « petit », « petite », « petits », « petites ». */
function adjectif(text: string, image: string): StarterWord {
  return {
    part: 'adjective', image, forms: [
      {text, grammar: {gender: 'masculine', number: 'singular'}},
      {text: `${text}e`, grammar: {gender: 'feminine', number: 'singular'}},
      {text: `${text}s`, grammar: {gender: 'masculine', number: 'plural'}},
      {text: `${text}es`, grammar: {gender: 'feminine', number: 'plural'}},
    ],
  };
}

const IMAGES = {
  want: 'EN-symbols/want_,_to.svg',
  eat: 'EN-symbols/eat_,_to.svg',
  drink: 'EN-symbols/drink_,_to.svg',
  play: 'EN-symbols/play_,_to.svg',
  apple: 'EN-symbols/apple.svg',
  banana: 'EN-symbols/banana_bunch.svg',
  ball: 'EN-symbols/ball.svg',
  small: 'EN-symbols/little.svg',
  big: 'EN-symbols/large.svg',
  happy: 'EN-symbols/happy_man.svg',
};

/**
 * Page « Phrases » : de quoi essayer l'accord et la conjugaison. Les mots sont choisis pour
 * que « je » ne soit jamais suivi d'une voyelle, AugCom n'écrivant pas les élisions (« j' »).
 */
export const STARTER_WORDS: Record<Language, StarterWord[]> = {
  fr: [
    word('pronoun', 'je', {person: 'first', number: 'singular'}),
    word('pronoun', 'tu', {person: 'second', number: 'singular'}),
    word('pronoun', 'il', {person: 'third', number: 'singular', gender: 'masculine'}),
    word('pronoun', 'elle', {person: 'third', number: 'singular', gender: 'feminine'}),
    word('pronoun', 'nous', {person: 'first', number: 'plural'}),
    word('pronoun', 'vous', {person: 'second', number: 'plural'}),
    word('pronoun', 'ils', {person: 'third', number: 'plural', gender: 'masculine'}),
    word('pronoun', 'elles', {person: 'third', number: 'plural', gender: 'feminine'}),
    verbe('être', null, {
      present: 'suis es est sommes êtes sont',
      imperfect: '- étais était étions étiez étaient',
      future: 'serai seras sera serons serez seront',
    }),
    verbe('vouloir', IMAGES.want, {
      present: 'veux veux veut voulons voulez veulent',
      imperfect: 'voulais voulais voulait voulions vouliez voulaient',
      future: 'voudrai voudras voudra voudrons voudrez voudront',
    }),
    verbe('manger', IMAGES.eat, {
      present: 'mange manges mange mangeons mangez mangent',
      imperfect: 'mangeais mangeais mangeait mangions mangiez mangeaient',
      future: 'mangerai mangeras mangera mangerons mangerez mangeront',
    }),
    verbe('boire', IMAGES.drink, {
      present: 'bois bois boit buvons buvez boivent',
      imperfect: 'buvais buvais buvait buvions buviez buvaient',
      future: 'boirai boiras boira boirons boirez boiront',
    }),
    verbe('jouer', IMAGES.play, {
      present: 'joue joues joue jouons jouez jouent',
      imperfect: 'jouais jouais jouait jouions jouiez jouaient',
      future: 'jouerai joueras jouera jouerons jouerez joueront',
    }),
    word('article', 'le', {gender: 'masculine', number: 'singular'}),
    word('article', 'la', {gender: 'feminine', number: 'singular'}),
    word('article', 'les', {number: 'plural'}),
    word('article', 'un', {gender: 'masculine', number: 'singular'}),
    word('article', 'une', {gender: 'feminine', number: 'singular'}),
    word('article', 'des', {number: 'plural'}),
    noun('pomme', 'pommes', IMAGES.apple, 'feminine'),
    noun('banane', 'bananes', IMAGES.banana, 'feminine'),
    noun('ballon', 'ballons', IMAGES.ball, 'masculine'),
    adjectif('petit', IMAGES.small),
    adjectif('grand', IMAGES.big),
    adjectif('content', IMAGES.happy),
  ],
  en: [
    word('pronoun', 'I', {person: 'first', number: 'singular'}),
    word('pronoun', 'you', {person: 'second'}),
    word('pronoun', 'he', {person: 'third', number: 'singular', gender: 'masculine'}),
    word('pronoun', 'she', {person: 'third', number: 'singular', gender: 'feminine'}),
    word('pronoun', 'it', {person: 'third', number: 'singular', gender: 'neuter'}),
    word('pronoun', 'we', {person: 'first', number: 'plural'}),
    word('pronoun', 'they', {person: 'third', number: 'plural'}),
    {
      part: 'verb', image: null, forms: [
        {text: 'to be', grammar: {tense: 'infinitive'}},
        {text: 'am', grammar: {person: 'first', number: 'singular', tense: 'present'}},
        {text: 'is', grammar: {person: 'third', number: 'singular', tense: 'present'}},
        {text: 'are', grammar: {person: 'second', tense: 'present'}},
        {text: 'are', grammar: {number: 'plural', tense: 'present'}},
        {text: 'was', grammar: {person: 'first', number: 'singular', tense: 'past'}},
        {text: 'was', grammar: {person: 'third', number: 'singular', tense: 'past'}},
        {text: 'were', grammar: {person: 'second', tense: 'past'}},
        {text: 'were', grammar: {number: 'plural', tense: 'past'}},
        {text: 'will be', grammar: {tense: 'future'}},
      ],
    },
    verb('want', 'wants', 'wanted', IMAGES.want),
    verb('eat', 'eats', 'ate', IMAGES.eat),
    verb('drink', 'drinks', 'drank', IMAGES.drink),
    verb('play', 'plays', 'played', IMAGES.play),
    word('article', 'the'),
    word('article', 'a', {number: 'singular'}),
    word('determiner', 'some', {number: 'plural'}),
    noun('apple', 'apples', IMAGES.apple),
    noun('banana', 'bananas', IMAGES.banana),
    noun('ball', 'balls', IMAGES.ball),
    word('adjective', 'small', {}, IMAGES.small),
    word('adjective', 'big', {}, IMAGES.big),
    word('adjective', 'happy', {}, IMAGES.happy),
    word('conjunction', 'and'),
  ],
};
