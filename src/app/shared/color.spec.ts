import {describeColor} from './color';

describe('Nom des couleurs', () => {
  it('donne un nom simple et un ton', () => {
    const names = Object.fromEntries(['#ffffff', '#000000', '#dddddd', '#ff0000', '#800000', '#9A6324', '#f58231', '#ffe119',
      '#bfef45', '#004cff', '#000075', '#42d4f4', '#911eb4', '#fabebe', 'red']
      .map(color => [color, Object.values(describeColor(color)).filter(Boolean).join(' ')]));
    expect(names).toStrictEqual({
      '#ffffff': 'white', '#000000': 'black', '#dddddd': 'grey light', '#ff0000': 'red', '#800000': 'red dark',
      '#9A6324': 'brown', '#f58231': 'orange', '#ffe119': 'yellow', '#bfef45': 'green', '#004cff': 'blue',
      '#000075': 'blue dark', '#42d4f4': 'turquoise', '#911eb4': 'purple', '#fabebe': 'pink', 'red': 'red',
    });
  });
});
