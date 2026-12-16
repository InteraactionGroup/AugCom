import {elide, joinWords} from './elision';

/** Phrase écrite à partir de cases séparées par « | ». */
function write(sentence: string): string {
  return joinWords(elide(sentence.split('|').map(text => ({text, spoken: text}))).map(word => word.text));
}

describe('Élisions', () => {
  it.each([
    ['je|aime|la|école', 'j\'aime l\'école'],
    ['je|ne|ai|pas', 'je n\'ai pas'],
    ['je|te|écoute', 'je t\'écoute'],
    ['il|se|habille', 'il s\'habille'],
    ['je|y|vais', 'j\'y vais'],
    ['un|verre|de|eau', 'un verre d\'eau'],
    ['la|œuf', 'l\'œuf'],
    ['le|Été', 'l\'Été'],
    ['JE|AIME', 'J\'AIME'],
    ['parce que|il|est|là', 'parce qu\'il est là'],
    ['est-ce que|elle|vient', 'est-ce qu\'elle vient'],
    ['si|il|pleut', 's\'il pleut'],
    ['ce|est|bon', 'c\'est bon'],
    ['que|hier soir', 'qu\'hier soir'],
    ['il|le|a', 'il l\'a'],
  ])('%s', (words, expected) => {
    expect(write(words)).toBe(expected);
  });

  it.each([
    'je|veux|le|ballon', 'le|oui', 'le|onze', 'le|yaourt', 'si|elle|vient', 'ce|arbre', 'donne-le|à|maman', 'donne|le|à|maman',
    'elle|aime', 'je', 'la|8', 'le|!',
  ])('sans élision : %s', words => {
    expect(write(words)).toBe(words.replace(/\|/g, ' '));
  });

  // Mots classés par le Wiktionnaire (15/12/2026).
  it('h muet et h aspiré', () => {
    for (const word of ['habit', 'haltère', 'hameçon', 'harmonica', 'herbe', 'héroïne', 'heure', 'hier', 'histoire', 'hiver', 'homme', 'hôpital', 'huile', 'huître', 'humide', 'hygiène']) {
      expect(write(`le|${word}`), word).toBe(`l'${word}`);
    }
    for (const word of ['hache', 'hamac', 'hamburger', 'haricot', 'haut', 'hérisson', 'héros', 'hibou', 'hippie', 'hochet', 'homard', 'huit', 'hurler']) {
      expect(write(`le|${word}`), word).toBe(`le ${word}`);
    }
  });

  it('la prononciation suit, sauf si elle est personnalisée', () => {
    const [je, aime] = elide([{text: 'je', spoken: 'je'}, {text: 'aime', spoken: 'ème'}]);
    expect([je, aime]).toStrictEqual([{text: 'j\'', spoken: 'j\''}, {text: 'aime', spoken: 'ème'}]);
    expect(elide([{text: 'je', spoken: 'moi'}, {text: 'aime', spoken: 'aime'}])[0]).toStrictEqual({text: 'j\'', spoken: 'moi'});
  });
});
