import {conjugate} from '../grammar/conjugation';
import {PictogramIndex} from './pictogram-catalog';
import {matchWords, PictogramMatch} from './pictogram-search';

/** Formes de plusieurs verbes où l'un est, en communication, presque toujours le bon. */
const USUAL_VERB: Record<string, string> = {suis: 'être'};

/**
 * Mots-clés qui ressemblent à un infinitif et dont une « forme » serait un mot courant :
 * « cher » → « chez », « foyer » → « foie », « messager » → « message ».
 */
const NOT_VERBS = new Set(('archer berger boucher boulanger cher cocher cuir étranger foyer fromager gaucher horloger imager '
  + 'ménager messager oreiller rocher usager vacher verger').split(' '));

/** Mot tel qu'il se compare à une forme conjuguée : les accents comptent (« a » n'est pas « à »). */
const exact = (word: string) => word.trim().toLowerCase().normalize('NFC');

/**
 * Pictogramme de l'infinitif pour chaque forme conjuguée française : « mange » → « manger »,
 * « fais du vélo » → « faire du vélo ». Les infinitifs sont ceux des mots-clés des index. Une
 * forme commune à plusieurs verbes est laissée de côté, sauf {@link USUAL_VERB}.
 */
export function matchVerbForms(indexes: readonly PictogramIndex[], words: readonly string[]): Map<string, PictogramMatch> {
  // Une lettre seule est une touche de clavier, pas « avoir ».
  const wanted = new Set(words.map(exact).filter(word => word.length > 1));
  const infinitives = new Map<string, Set<string>>();
  const seen = new Set<string>();
  for (const index of indexes) {
    for (const keyword of index.entries.flatMap(entry => entry.keywords['fr'] ?? [])) {
      const infinitive = exact(keyword);
      if (seen.has(infinitive)) continue;
      seen.add(infinitive);
      const verb = NOT_VERBS.has(infinitive) ? null : conjugate(infinitive);
      if (!verb) continue;
      for (const form of [...verb.present, ...verb.imperfect, ...verb.future]) {
        if (!form || !wanted.has(form)) continue;
        infinitives.set(form, (infinitives.get(form) ?? new Set()).add(infinitive));
      }
    }
  }
  const chosen = new Map<string, string>();
  for (const word of words) {
    const verbs = infinitives.get(exact(word));
    if (!verbs) continue;
    const usual = USUAL_VERB[exact(word)];
    if (usual) {
      if (verbs.has(usual)) chosen.set(word, usual);
    } else if (verbs.size === 1) {
      chosen.set(word, [...verbs][0]);
    }
  }
  const images = matchWords(indexes, [...chosen.values()], 'fr');
  return new Map([...chosen].flatMap(([word, infinitive]) => {
    const image = images.get(infinitive);
    return image ? [[word, image] as const] : [];
  }));
}
