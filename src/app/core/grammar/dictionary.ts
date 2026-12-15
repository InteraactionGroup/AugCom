import {Language} from '../i18n/i18n.service';
import {GENDERS, Grammar, NUMBERS, PartOfSpeech, PERSONS, Tile, WordForm} from '../model/board.model';
import {Conjugation} from './conjugation';

/** Un sens du mot cherché : sa nature et ses formes, la première étant celle du dictionnaire. */
export interface DictionaryEntry {
  partOfSpeech: PartOfSpeech;
  forms: {text: string; grammar: Grammar}[];
}

/** Ligne de réponse de DBnary (valeurs brutes, adresses comprises). */
export type DictionaryRow = Partial<Record<'entry' | 'part' | 'kind' | 'text' | 'number' | 'gender', string>>;

const PARTS: readonly PartOfSpeech[] = ['noun', 'properNoun', 'adjective', 'verb', 'adverb'];
const COMPARED = ['person', 'number', 'gender', 'tense'] as const;

/** Requête SPARQL : toutes les formes des entrées dont le titre est l'une des graphies de `word`. */
export function dictionaryQuery(word: string, language: Language): string {
  const labels = spellings(word).map(text => `${JSON.stringify(text)}@${language}`).join(' ');
  return `PREFIX ontolex: <http://www.w3.org/ns/lemon/ontolex#>
PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>
PREFIX lexinfo: <http://www.lexinfo.net/ontology/2.0/lexinfo#>
SELECT DISTINCT ?entry ?part ?kind ?text ?number ?gender WHERE {
  VALUES ?label { ${labels} }
  ?entry rdfs:label ?label ; lexinfo:partOfSpeech ?part ; ?kind ?form .
  FILTER(STRSTARTS(STR(?entry), "http://kaiko.getalp.org/dbnary/${language === 'fr' ? 'fra' : 'eng'}/"))
  FILTER(?kind IN (ontolex:canonicalForm, ontolex:otherForm))
  ?form ontolex:writtenRep ?text .
  OPTIONAL { ?form lexinfo:number ?number }
  OPTIONAL { ?form lexinfo:gender ?gender }
} LIMIT 500`;
}

/** Le mot tel quel et en minuscules, avec l'apostrophe droite ou courbe (celle du Wiktionnaire). */
function spellings(word: string): string[] {
  const text = word.trim().replace(/\s+/g, ' ');
  return [...new Set([text, text.toLowerCase()].flatMap(item => [item, item.replace(/'/g, '’')]))];
}

/** Regroupe les lignes de DBnary en entrées, sans doublon. */
export function dictionaryEntries(rows: readonly DictionaryRow[], language: Language): DictionaryEntry[] {
  const groups = new Map<string, DictionaryRow[]>();
  for (const row of rows) {
    if (!row.entry) continue;
    groups.set(row.entry, [...(groups.get(row.entry) ?? []), row]);
  }
  const entries = [...groups.values()].flatMap(group => {
    const partOfSpeech = PARTS.find(part => part === localName(group[0].part));
    const forms = partOfSpeech ? entryForms(group, partOfSpeech, language) : [];
    return partOfSpeech && forms.length ? [{partOfSpeech, forms}] : [];
  });
  // « chat » a trois entrées aux mêmes formes : une seule suffit. La plus complète est gardée.
  return entries.filter((entry, i) => !entries.some((other, j) => i !== j
    && other.partOfSpeech === entry.partOfSpeech && includesForms(other, entry)
    && (j < i || !includesForms(entry, other))));
}

function entryForms(rows: readonly DictionaryRow[], part: PartOfSpeech, language: Language): DictionaryEntry['forms'] {
  const readings = rows.flatMap(row => {
    // Certaines graphies sont suivies de leur prononciation : « cheval \ʃə.val\ ».
    const text = row.text?.split('\\')[0].trim();
    if (!text) return [];
    const number = NUMBERS.find(value => value === localName(row.number));
    const gender = GENDERS.find(value => value === localName(row.gender));
    return [{text, number, gender, canonical: localName(row.kind) === 'canonicalForm'}];
  });
  const canonical = readings.find(item => item.canonical)?.text;
  const hasOthers = readings.some(item => item.text !== canonical);

  const forms: DictionaryEntry['forms'] = [];
  for (const {text, number, gender} of readings) {
    // La forme du dictionnaire est répétée, moins précise, à côté des formes fléchies.
    if (!number && readings.some(item => item.text === text && item.number)) continue;
    const grammar: Grammar = {};
    if (gender) grammar.gender = gender;
    if (number) grammar.number = number;
    // En anglais, le nombre des noms n'est pas donné : « apple », autre forme « apples ».
    else if (language === 'en' && part === 'noun' && hasOthers) grammar.number = text === canonical ? 'singular' : 'plural';
    if (language === 'fr' && part === 'verb' && text === canonical) grammar.tense = 'infinitive';

    const same = forms.find(form => form.text === text && form.grammar.number === grammar.number);
    if (!same) forms.push({text, grammar});
    // Même mot aux deux genres (« faciles ») : une seule forme, qui convient à tous.
    else if (same.grammar.gender !== grammar.gender) delete same.grammar.gender;
  }
  const rank = ({grammar}: DictionaryEntry['forms'][number]) =>
    (grammar.number === 'singular' ? 0 : grammar.number === 'plural' ? 2 : 4) + (grammar.gender === 'feminine' ? 1 : 0);
  return forms.sort((a, b) => rank(a) - rank(b));
}

/** Verbe conjugué, sous la forme d'une entrée : l'infinitif, puis les formes qui existent. */
export function conjugationEntry(infinitive: string, conjugation: Conjugation): DictionaryEntry {
  const conjugated = (['present', 'imperfect', 'future'] as const).flatMap(tense => conjugation[tense].flatMap((text, i) =>
    (text === null ? [] : [{text, grammar: {person: PERSONS[i % 3], number: NUMBERS[i < 3 ? 0 : 1], tense}}])));
  return {partOfSpeech: 'verb', forms: [{text: infinitive.trim(), grammar: {tense: 'infinitive'}}, ...conjugated]};
}

/**
 * Applique une entrée à une case : nature, grammaire des formes déjà présentes, formes
 * manquantes à la suite. Aucune forme n'est retirée et la première reste la première.
 */
export function applyEntry(tile: Tile, entry: DictionaryEntry): Tile {
  const forms: WordForm[] = [...tile.forms];
  const used = new Set<number>();
  // Le choix d'une autre nature remplace la grammaire ; sinon il la complète.
  const keepGrammar = tile.partOfSpeech === 'none' || tile.partOfSpeech === entry.partOfSpeech;
  for (const {text, grammar} of entry.forms) {
    const index = forms.findIndex((form, i) => !used.has(i) && sameText(form.text, text)
      && (!keepGrammar || compatible(form.grammar, grammar, entry.partOfSpeech)));
    if (index >= 0) {
      used.add(index);
      forms[index] = {...forms[index], grammar: {...(keepGrammar ? forms[index].grammar : {}), ...grammar}};
    } else {
      used.add(forms.length);
      forms.push({text: likeCase(text, tile.forms[0].text), spokenText: null, image: structuredClone(tile.forms[0].image), grammar: {...grammar}});
    }
  }
  return {...tile, partOfSpeech: entry.partOfSpeech, forms};
}

/** Un nom n'a qu'un genre : choisir « livre » féminin après « livre » masculin le corrige. */
function compatible(a: Grammar, b: Grammar, part: PartOfSpeech): boolean {
  return COMPARED.every(key => !a[key] || !b[key] || a[key] === b[key] || (key === 'gender' && part === 'noun'));
}

function includesForms(entry: DictionaryEntry, other: DictionaryEntry): boolean {
  return other.forms.every(form => entry.forms.some(item => item.text === form.text
    && item.grammar.number === form.grammar.number && item.grammar.gender === form.grammar.gender));
}

function sameText(a: string, b: string): boolean {
  const normalize = (text: string) => text.trim().toLowerCase().replace(/’/g, '\'');
  return normalize(a) === normalize(b);
}

/** Reprend les majuscules de la case : « Pomme » → « Pommes », « POMME » → « POMMES ». */
function likeCase(text: string, model: string): string {
  const word = model.trim();
  if (word.length > 1 && word === word.toUpperCase() && word !== word.toLowerCase()) return text.toUpperCase();
  return word[0] !== word[0]?.toLowerCase() ? text[0].toUpperCase() + text.slice(1) : text;
}

/** Fin d'une adresse : `…/lexinfo#plural` → `plural`. */
function localName(address: string | undefined): string | undefined {
  return address?.slice(address.lastIndexOf('#') + 1);
}
