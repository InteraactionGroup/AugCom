import {conjugate} from '../grammar/conjugation';
import {Tile} from '../model/board.model';
import {PictogramMatch} from '../pictograms/pictogram-search';

/** Pictogrammes trouvés pour des mots : celui du mot même, celui de l'infinitif si c'est une forme conjuguée. */
export interface WordMatches {
  words: ReadonlyMap<string, PictogramMatch>;
  verbs: ReadonlyMap<string, PictogramMatch>;
}

/** Nombre minimal de verbes différents pour reconnaître une couleur de verbes. */
const MIN_VERBS = 5;

/**
 * Couleurs que l'auteur réserve aux verbes : beaucoup de grilles colorent les mots selon leur
 * nature. Une couleur est retenue si au moins la moitié de ses mots différents sont des verbes.
 */
export function verbColors(tiles: readonly Tile[], verbs: WordMatches['verbs']): Set<string> {
  const labels = new Map<string, Set<string>>();
  for (const {style, forms} of tiles) {
    if (style.background) labels.set(style.background, (labels.get(style.background) ?? new Set()).add(forms[0].text));
  }
  const isVerb = (label: string) => verbs.has(label) || conjugate(label) !== null;
  return new Set([...labels].filter(([, words]) => {
    const count = [...words].filter(isVerb).length;
    return count >= MIN_VERBS && count * 2 >= words.size;
  }).map(([color]) => color));
}

/**
 * Pictogramme d'une case d'après ses mots, du plus au moins précis. Une image fausse gêne plus
 * qu'une image absente :
 * - si la grille a une couleur de verbes, l'infinitif ne sert que sur les cases de cette
 *   couleur (« bois » y est « boire », ailleurs le matériau ; « raie » n'est pas « rayer ») ;
 * - sinon, un mot qui est à la fois un nom et un verbe reste sans image.
 */
export function wordImage(words: readonly string[], background: string | null, matches: WordMatches, colors: ReadonlySet<string>): PictogramMatch | null {
  for (const word of words) {
    const same = matches.words.get(word);
    const verb = matches.verbs.get(word);
    if (colors.size) {
      const image = background !== null && colors.has(background) ? verb ?? same : same;
      if (image) return image;
    } else if (same && verb) {
      return same.library === verb.library && same.path === verb.path ? same : null;
    } else if (same ?? verb) {
      return (same ?? verb)!;
    }
  }
  return null;
}
