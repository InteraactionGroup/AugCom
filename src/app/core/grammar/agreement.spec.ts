import {Language} from '../i18n/i18n.service';
import {Grammar, PartOfSpeech, WordForm} from '../model/board.model';
import {createStarterBoard} from '../model/starter-board';
import {agreedForm, availableTenses, TenseChoice, Word} from './agreement';

const form = (text: string, grammar: Grammar = {}): WordForm => ({text, spokenText: null, image: null, grammar});

/**
 * Compose une phrase avec les cases de la grille d'exemple (désignées par leur première
 * forme), chacune prenant la forme que l'application afficherait à ce moment.
 */
function compose(words: string, language: Language = 'fr', tense: TenseChoice = 'present'): string {
  const tiles = createStarterBoard('p', language).pages.flatMap(page => page.tiles);
  const sentence: (Word & {text: string})[] = [];
  for (const word of words.split(' ')) {
    const tile = tiles.find(item => item.forms[0].text.replace(/ /g, '_') === word);
    if (!tile) throw new Error(`Case absente : ${word}`);
    const {text, grammar} = agreedForm(tile, sentence, tense);
    sentence.push({partOfSpeech: tile.partOfSpeech, grammar, text});
  }
  return sentence.map(word => word.text).join(' ');
}

describe('Accord et conjugaison', () => {
  it('le verbe suit le dernier pronom ou nom, puis l\'infinitif', () => {
    expect(compose('manger')).toBe('manger');
    expect(compose('je manger')).toBe('je mange');
    expect(compose('nous manger')).toBe('nous mangeons');
    expect(compose('moi je vouloir manger')).toBe('moi je veux manger');
    expect(compose('ils vouloir boire')).toBe('ils veulent boire');
    expect(compose('les ballon être petit')).toBe('les ballons sont petits');
    expect(compose('la pomme être petit')).toBe('la pomme est petite');
  });

  it('le nom suit son déterminant, même de l\'autre côté d\'un adjectif', () => {
    expect(compose('les pomme')).toBe('les pommes');
    expect(compose('je manger une banane')).toBe('je mange une banane');
    expect(compose('des petit ballon')).toBe('des petits ballons');
    // Article au mauvais genre : le nombre reste juste.
    expect(compose('le pomme')).toBe('le pomme');
    expect(compose('pomme')).toBe('pomme');
  });

  it('l\'adjectif suit le nom, le pronom ou le déterminant', () => {
    expect(compose('elle être content')).toBe('elle est contente');
    expect(compose('elles être content')).toBe('elles sont contentes');
    expect(compose('la petit banane')).toBe('la petite banane');
    expect(compose('il vouloir les pomme petit')).toBe('il veut les pommes petites');
    expect(compose('petit')).toBe('petit');
  });

  it('le temps choisi s\'applique au verbe conjugué seulement', () => {
    expect(compose('je vouloir manger', 'fr', 'past')).toBe('je voulais manger');
    expect(compose('vous jouer', 'fr', 'future')).toBe('vous jouerez');
    // « j'étais » n'est pas proposé (« je étais » serait faux) : le verbe garde sa forme habituelle.
    expect(compose('je être', 'fr', 'past')).toBe('je être');
  });

  it('en anglais', () => {
    expect(compose('he want eat', 'en')).toBe('he wants to eat');
    expect(compose('they eat some apple', 'en')).toBe('they eat some apples');
    expect(compose('we to_be happy', 'en')).toBe('we are happy');
    expect(compose('you to_be', 'en', 'past')).toBe('you were');
    expect(compose('she drink', 'en', 'future')).toBe('she will drink');
  });

  it('sans forme adaptée ou sans nature, garde la première forme', () => {
    const subject: Word[] = [{partOfSpeech: 'pronoun', grammar: {person: 'second', number: 'plural'}}];
    const tile = (partOfSpeech: PartOfSpeech, ...forms: WordForm[]) => agreedForm({partOfSpeech, forms}, subject, 'past').text;
    const mange = form('mange', {person: 'first', number: 'singular'});
    expect(tile('verb', form('manger', {tense: 'infinitive'}), mange)).toBe('manger');
    expect(tile('none', form('manger'), form('mangiez', {person: 'second'}))).toBe('manger');
    // Forme sans temps : elle vaut pour le présent, pas pour le passé demandé.
    expect(tile('verb', form('manger', {tense: 'infinitive'}), form('mangez', {person: 'second', number: 'plural'}))).toBe('manger');
    // Le passé est préféré à l'imparfait, quel que soit l'ordre.
    expect(tile('verb', form('mangiez', {person: 'second', tense: 'imperfect'}), form('avez mangé', {person: 'second', tense: 'past'}))).toBe('avez mangé');
  });

  it('annonce les temps disponibles', () => {
    const tiles = createStarterBoard('p', 'fr').pages.flatMap(page => page.tiles);
    expect(availableTenses(tiles)).toStrictEqual(['present', 'past', 'future']);
    expect(availableTenses(tiles.filter(tile => tile.partOfSpeech !== 'verb'))).toStrictEqual([]);
  });
});
