import {createTile} from '../model/board-editing';
import {parseBoard} from '../model/board-validation';
import {createStarterBoard} from '../model/starter-board';
import {agreedForm, Word} from './agreement';
import {conjugate} from './conjugation';
import {applyEntry, conjugationEntry} from './dictionary';

/** « présent | imparfait (je, nous) | futur (je) ». */
function summary(verb: string): string | null {
  const result = conjugate(verb);
  return result && [result.present.join(' '), `${result.imperfect[0]} ${result.imperfect[3]}`, result.future[0]].join(' | ');
}

describe('Conjugaison française', () => {
  // Formes confirmées par les tableaux du Wiktionnaire (15/12/2026).
  it.each([
    ['aimer', 'aime aimes aime aimons aimez aiment | aimais aimions | aimerai'],
    ['manger', 'mange manges mange mangeons mangez mangent | mangeais mangions | mangerai'],
    ['commencer', 'commence commences commence commençons commencez commencent | commençais commencions | commencerai'],
    ['acheter', 'achète achètes achète achetons achetez achètent | achetais achetions | achèterai'],
    ['préférer', 'préfère préfères préfère préférons préférez préfèrent | préférais préférions | préfèrerai'],
    ['appeler', 'appelle appelles appelle appelons appelez appellent | appelais appelions | appellerai'],
    ['jeter', 'jette jettes jette jetons jetez jettent | jetais jetions | jetterai'],
    ['essuyer', 'essuie essuies essuie essuyons essuyez essuient | essuyais essuyions | essuierai'],
    ['créer', 'crée crées crée créons créez créent | créais créions | créerai'],
    ['rester', 'reste restes reste restons restez restent | restais restions | resterai'],
    ['finir', 'finis finis finit finissons finissez finissent | finissais finissions | finirai'],
    ['attendre', 'attends attends attend attendons attendez attendent | attendais attendions | attendrai'],
    ['être', 'suis es est sommes êtes sont | étais étions | serai'],
    ['avoir', 'ai as a avons avez ont | avais avions | aurai'],
    ['aller', 'vais vas va allons allez vont | allais allions | irai'],
    ['faire', 'fais fais fait faisons faites font | faisais faisions | ferai'],
    ['dire', 'dis dis dit disons dites disent | disais disions | dirai'],
    ['devoir', 'dois dois doit devons devez doivent | devais devions | devrai'],
    ['voir', 'vois vois voit voyons voyez voient | voyais voyions | verrai'],
    ['recevoir', 'reçois reçois reçoit recevons recevez reçoivent | recevais recevions | recevrai'],
    ['revenir', 'reviens reviens revient revenons revenez reviennent | revenais revenions | reviendrai'],
    ['comprendre', 'comprends comprends comprend comprenons comprenez comprennent | comprenais comprenions | comprendrai'],
    ['peindre', 'peins peins peint peignons peignez peignent | peignais peignions | peindrai'],
    ['écrire', 'écris écris écrit écrivons écrivez écrivent | écrivais écrivions | écrirai'],
  ])('%s', (verb, expected) => {
    expect(summary(verb)).toBe(expected);
  });

  it('même fin, conjugaison différente : partir et répartir, servir et asservir', () => {
    expect(conjugate('repartir')!.present[3]).toBe('repartons');
    expect(conjugate('répartir')!.present[3]).toBe('répartissons');
    expect(conjugate('asservir')!.present[3]).toBe('asservissons');
    expect(conjugate('interdire')!.present[4]).toBe('interdisez');
  });

  it('formes qui n\'existent pas, mots qui suivent le verbe, majuscules', () => {
    expect(conjugate('pleuvoir')).toStrictEqual({
      present: [null, null, 'pleut', null, null, null],
      imperfect: [null, null, 'pleuvait', null, null, null],
      future: [null, null, 'pleuvra', null, null, null],
    });
    expect(conjugate(' Faire  du vélo')!.present[3]).toBe('faisons du vélo');
  });

  it('ne devine rien : verbe sans modèle connu, pronominal, mot qui n\'est pas un infinitif', () => {
    for (const word of ['clore', 'gésir', 'frire', 'surseoir', 'choir', 'se laver', 's\'habiller', 'pomme', 'mange', 'mer', 're', '']) {
      expect(conjugate(word), word).toBeNull();
    }
  });

  it('ajoutées à une case, les formes suivent le sujet et le temps ; la grille reste valide', () => {
    const tile = createTile(3, 0);
    tile.forms[0] = {text: 'Regarder', spokenText: null, image: null, grammar: {}};
    const entry = conjugationEntry('Regarder', conjugate('Regarder')!);
    const result = applyEntry(tile, entry);
    expect(result.forms).toHaveLength(19);
    expect(result.forms[0]).toMatchObject({text: 'Regarder', grammar: {tense: 'infinitive'}});
    expect(applyEntry(result, entry)).toStrictEqual(result);

    const we: Word[] = [{partOfSpeech: 'pronoun', grammar: {person: 'first', number: 'plural'}}];
    expect(agreedForm(result, we, 'present').text).toBe('Regardons');
    expect(agreedForm(result, we, 'past').text).toBe('Regardions');
    expect(agreedForm(result, we, 'future').text).toBe('Regarderons');

    const board = createStarterBoard('p', 'fr');
    board.pages[0].tiles.push(result);
    expect(parseBoard(structuredClone(board))).toStrictEqual(board);
  });
});
