import {sameData} from './same-data';

describe('Égalité de données', () => {
  it('compare le contenu, en profondeur', () => {
    const tile = {id: 'a', forms: [{text: 'un', image: null}], grammar: {}};
    expect(sameData(tile, structuredClone(tile))).toBe(true);
    expect(sameData(tile, {...tile, forms: [{text: 'deux', image: null}]})).toBe(false);
    expect(sameData(tile, {...tile, forms: []})).toBe(false);
  });

  it('distingue clé absente, valeur nulle, tableau et objet', () => {
    expect(sameData({a: undefined}, {b: undefined})).toBe(false);
    expect(sameData({a: null}, {a: {}})).toBe(false);
    expect(sameData([], {})).toBe(false);
  });
});
