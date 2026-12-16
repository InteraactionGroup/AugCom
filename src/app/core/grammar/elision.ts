/**
 * Élisions françaises entre les mots de la phrase : « je » + « aime » → « j'aime ».
 *
 * Le dernier mot d'une case compte aussi : « parce que » + « il » → « parce qu'il ».
 */

export interface SpokenWord {
  text: string;
  spoken: string;
}

/** Mot élidable en fin de case, seul ou après une espace (pas « donne-le »). */
const ELIDABLE = /(^|\s)(je|me|te|se|le|la|de|ne|que|jusque|lorsque|puisque|quoique|ce|si)$/i;

/**
 * Débuts de mots à h muet, devant lesquels on élide (« l'hôpital ») ; les autres h sont
 * traités comme aspirés (« le haricot »). Listes contrôlées avec les catégories « h muet »
 * et « h aspiré » du Wiktionnaire (voir MODERNISATION.md).
 */
const SILENT_H = new RegExp(`^h(${[
  // ha
  'abi[lt]', 'alei', 'alieut', 'allali', 'alluc', 'alog', 'altere', 'altero', 'amecon', 'apl', 'armo',
  // he, sauf héros, hérisson, hérisser, hernie, héron, heurter…
  'eb', 'ecat', 'ect', 'ed', 'eg[eé]', 'el(as|i)', 'em[aio]', 'emor', 'epat', 'epi', 'ept',
  'erald', 'erb', 'ered', 'ere[st]', 'erit', 'eroi', 'erm[ei]', 'esit', 'eter', 'eur(e|eu)', 'ex',
  // hi, sauf hibou, hideux, hiérarchie, hippie, hisser, hit…
  'ibern', 'ibisc', 'ier(?![a-z])', 'ilar', 'indou', 'ipp(iq|o|u)', 'irond', 'ispan', 'isto', 'iv',
  // ho
  'olis', 'olo[cg]', 'ome[lo]', 'om[io]', 'omm', 'onne', 'onor', 'opit', 'orai', 'oriz', 'orlog', 'ormon', 'oro', 'orr', 'orten', 'ospi', 'ost', 'ote',
  // hu, hy
  'ui(l|ss|tr)', 'um[aeiou]', 'umble', 'urluberlu', 'y(?!ene)',
].join('|')})`);

/** Voyelle prononcée au début du mot : ni « oui », ni « onze », ni « yaourt ». */
export function startsWithVowel(text: string): boolean {
  // Accents, guillemets et ligatures retirés : « Été » → « ete », « œuf » → « oeuf ».
  const word = text.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z\s'’-]/g, '').trim();
  if (word.startsWith('h')) return SILENT_H.test(word);
  if (word.startsWith('y')) return /^y(eux)?(?![a-z])/.test(word);
  return /^[aeiou]/.test(word) && !/^(oui|ouistiti|onz|ululer|uhlan)/.test(word);
}

function elides(word: string, next: string): boolean {
  const after = next.trim().toLowerCase();
  switch (word.toLowerCase()) {
    // « s'il », mais « si elle ».
    case 'si':
      return /^ils?(\s|$)/.test(after);
    // « c'est », mais « ce arbre » demanderait « cet ».
    case 'ce':
      return /^(est|était|étaient)(\s|$)/.test(after);
    // « donne-le à maman » : l'élision ne vaut que pour le verbe « a ».
    case 'le':
    case 'la':
      return !/^à(\s|$)/.test(after) && startsWithVowel(after);
    default:
      return startsWithVowel(after);
  }
}

/** Les mots de la phrase, élidés : « j' », « aime ». Le texte prononcé suit le texte écrit. */
export function elide<T extends SpokenWord>(words: readonly T[]): T[] {
  return words.map((word, i) => {
    const next = words[i + 1];
    const last = ELIDABLE.exec(word.text.trim())?.[2];
    if (!next || !last || !elides(last, next.text)) return word;
    const cut = (text: string) => (ELIDABLE.test(text.trim()) ? `${text.trim().slice(0, -1)}'` : text);
    return {...word, text: cut(word.text), spoken: cut(word.spoken)};
  });
}

/** Assemble la phrase : pas d'espace après une élision. */
export function joinWords(texts: readonly string[]): string {
  return texts.join(' ').replace(/' /g, '\'');
}
