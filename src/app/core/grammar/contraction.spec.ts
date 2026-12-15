import {PartOfSpeech} from '../model/board.model';
import {contract} from './contraction';
import {elide, joinWords} from './elision';

const PARTS: Record<string, PartOfSpeech> = {N: 'noun', V: 'verb', P: 'pronoun', A: 'adjective', D: 'article'};

/** Cases séparées par « | » ; nature facultative après « / », « s » pour le pluriel : « arbres/Ns ». */
function words(sentence: string) {
  return sentence.split('|').map(item => {
    const [text, tag] = item.split('/');
    return {text, spoken: text, partOfSpeech: tag ? PARTS[tag[0]] : 'none' as const, grammar: tag?.[1] ? {number: 'plural' as const} : {}};
  });
}

const write = (sentence: string) => joinWords(contract(elide(words(sentence))).map(word => word.text));

describe('Contractions et formes devant voyelle', () => {
  it.each([
    ['je|vais|à|le|parc', 'je vais au parc'],
    ['je|parle|à|les|enfants', 'je parle aux enfants'],
    ['je|mange|de|le|pain', 'je mange du pain'],
    ['près de|les|arbres', 'près des arbres'],
    ['aller à|le parc', 'aller au parc'],
    ['jusque|à|le|bout', 'jusqu\'au bout'],
    ['à|le|hôpital', 'à l\'hôpital'],
    ['de|le|haricot', 'du haricot'],
    ['à|la|maison', 'à la maison'],
    ['À|le|parc', 'Au parc'],
    ['À|LE|PARC', 'AU PARC'],
    ['ce|arbre', 'cet arbre'],
    ['ce|homme/N', 'cet homme'],
    ['ma|amie', 'mon amie'],
    ['SA|ÉCOLE', 'SON ÉCOLE'],
    ['un|vieux/A|homme/N', 'un vieil homme'],
    ['un|beau/A|arbre/N', 'un bel arbre'],
  ])('%s', (sentence, expected) => {
    expect(write(sentence)).toBe(expected);
  });

  it.each([
    ['à|le', 'à le'],
    ['à|le|voir/V', 'à le voir'],
    ['de|les/P|aider', 'de les aider'],
    ['ce|est|bon', 'c\'est bon'],
    ['ce|à|quoi', 'ce à quoi'],
    ['ce|chat', 'ce chat'],
    ['ce|héros', 'ce héros'],
    ['ma|hache', 'ma hache'],
    ['les|vieux/As|arbres/Ns', 'les vieux arbres'],
    ['il|est|beau/A|aussi', 'il est beau aussi'],
    ['il|a|le|ballon', 'il a le ballon'],
  ])('sans contraction : %s', (sentence, expected) => {
    expect(write(sentence)).toBe(expected);
  });

  it('la prononciation suit ; une prononciation personnalisée n\'est ni perdue ni mélangée', () => {
    const spoken = (list: ReturnType<typeof words>) => joinWords(contract(list).map(word => word.spoken));
    expect(spoken(words('à|le|parc'))).toBe('au parc');
    const custom = words('à|le|parc');
    custom[1].spoken = 'leu';
    expect(spoken(custom)).toBe('à leu parc');
    const single = words('à|le parc');
    single[1].spoken = 'le grand parc';
    expect(spoken(single)).toBe('à le grand parc');
  });
});
