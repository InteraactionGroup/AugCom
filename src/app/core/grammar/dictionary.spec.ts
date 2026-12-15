import {createTile} from '../model/board-editing';
import {agreedForm} from './agreement';
import {applyEntry, dictionaryEntries, dictionaryQuery, DictionaryRow} from './dictionary';
import {DictionaryService} from './dictionary.service';

/** Lignes relevées dans DBnary le 15/12/2026, abrégées : « entrée|nature|forme|texte|nombre|genre » (`c` : forme canonique). */
function rows(...lines: string[]): DictionaryRow[] {
  const lexinfo = (value: string) => (value && value !== '-' ? `http://www.lexinfo.net/ontology/2.0/lexinfo#${value}` : undefined);
  return lines.map(line => {
    const [entry, part, kind, text, number, gender] = line.split('|');
    return {
      entry,
      part: lexinfo(part),
      kind: `http://www.w3.org/ns/lemon/ontolex#${kind === 'c' ? 'canonicalForm' : 'otherForm'}`,
      text,
      number: lexinfo(number),
      gender: lexinfo(gender),
    };
  });
}

const POMME = rows('p1|noun|o|pommes|plural|feminine', 'p1|noun|o|pomme|singular|feminine', 'p1|noun|c|pomme|-|feminine');
const FACILE = rows('f|adjective|o|faciles|plural|feminine', 'f|adjective|o|faciles|plural|masculine', 'f|adjective|o|facile|singular|feminine',
  'f|adjective|o|facile|singular|masculine', 'f|adjective|c|facile|-|feminine', 'f|adjective|c|facile|-|masculine');
const VIEUX = rows('v|adjective|o|vieilles|plural|feminine', 'v|adjective|o|vieux|plural|masculine', 'v|adjective|o|vieille|singular|feminine',
  'v|adjective|o|vieux|singular|masculine', 'v|adjective|o|vieil|-|-', 'v|adjective|c|vieux|-|-');

function tile(text: string) {
  const created = createTile(0, 0);
  created.forms[0] = {text, spokenText: null, image: {kind: 'library', library: 'essai', path: 'x.svg'}, grammar: {}};
  return created;
}

describe('Formes tirées de DBnary', () => {
  it('requête : graphies du mot, guillemets protégés', () => {
    const query = dictionaryQuery(' Aujourd\'hui ', 'fr');
    expect(query).toContain('VALUES ?label { "Aujourd\'hui"@fr "Aujourd’hui"@fr "aujourd\'hui"@fr "aujourd’hui"@fr }');
    expect(query).toContain('/dbnary/fra/');
    expect(dictionaryQuery('a" } x \\', 'en')).toContain('{ "a\\" } x \\\\"@en }');
  });

  it('nom : singulier puis pluriel, sans répéter la forme du dictionnaire', () => {
    expect(dictionaryEntries(POMME, 'fr')).toStrictEqual([{
      partOfSpeech: 'noun',
      forms: [{text: 'pomme', grammar: {gender: 'feminine', number: 'singular'}}, {text: 'pommes', grammar: {gender: 'feminine', number: 'plural'}}],
    }]);
  });

  it('adjectif : même mot aux deux genres = une forme sans genre ; même mot aux deux nombres = deux formes', () => {
    expect(dictionaryEntries(FACILE, 'fr')[0].forms).toStrictEqual([
      {text: 'facile', grammar: {number: 'singular'}}, {text: 'faciles', grammar: {number: 'plural'}},
    ]);
    expect(dictionaryEntries(VIEUX, 'fr')[0].forms.map(form => form.text)).toStrictEqual(['vieux', 'vieille', 'vieux', 'vieilles', 'vieil']);
  });

  it('prononciation retirée, entrées identiques réunies, natures inconnues écartées', () => {
    const entries = dictionaryEntries(rows('c1|noun|o|cheval \\ʃə.val\\ ou \\ʃfal\\|singular|masculine', 'c1|noun|o|chevaux|plural|masculine',
      'c2|noun|o|cheval|singular|masculine', 'c3|noun|o|chevaux|plural|masculine', 'c3|noun|o|cheval|singular|masculine',
      'c4|symbol|c|cheval|-|-'), 'fr');
    expect(entries.map(entry => entry.forms.map(form => form.text))).toStrictEqual([['cheval', 'chevaux']]);
  });

  it('anglais : nombre des noms déduit ; verbe français : infinitif', () => {
    expect(dictionaryEntries(rows('a|noun|o|apples|-|-', 'a|noun|c|apple|-|-'), 'en')[0].forms).toStrictEqual([
      {text: 'apple', grammar: {number: 'singular'}}, {text: 'apples', grammar: {number: 'plural'}},
    ]);
    expect(dictionaryEntries(rows('m|verb|c|manger|-|-'), 'fr')).toStrictEqual([
      {partOfSpeech: 'verb', forms: [{text: 'manger', grammar: {tense: 'infinitive'}}]},
    ]);
  });

  it('appliquer une entrée complète la case sans rien retirer, une seule fois, et l\'accord fonctionne', () => {
    const [pomme] = dictionaryEntries(POMME, 'fr');
    const original = tile('Pomme');
    original.forms.push({text: 'Pommettes', spokenText: 'x', image: null, grammar: {}});
    const result = applyEntry(original, pomme);
    expect(result.partOfSpeech).toBe('noun');
    expect(result.forms.map(form => form.text)).toStrictEqual(['Pomme', 'Pommettes', 'Pommes']);
    expect(result.forms[0].grammar).toStrictEqual({gender: 'feminine', number: 'singular'});
    expect(result.forms[2].image).toStrictEqual(original.forms[0].image);
    expect(original.forms).toHaveLength(2);
    expect(applyEntry(result, pomme)).toStrictEqual(result);
    expect(agreedForm(result, [{partOfSpeech: 'article', grammar: {number: 'plural'}}], 'present').text).toBe('Pommes');

    const vieux = applyEntry(tile('VIEUX'), dictionaryEntries(VIEUX, 'fr')[0]);
    expect(vieux.forms.map(form => form.text)).toStrictEqual(['VIEUX', 'VIEILLE', 'VIEUX', 'VIEILLES', 'VIEIL']);
  });

  it('changer d\'avis corrige le genre d\'un nom, et la grammaire si la nature change', () => {
    const livre = (gender: string) => dictionaryEntries(rows(`l|noun|o|livre|singular|${gender}`, `l|noun|o|livres|plural|${gender}`), 'fr')[0];
    const result = applyEntry(applyEntry(tile('livre'), livre('masculine')), livre('feminine'));
    expect(result.forms.map(form => [form.text, form.grammar.gender])).toStrictEqual([['livre', 'feminine'], ['livres', 'feminine']]);
    const verb = applyEntry(result, dictionaryEntries(rows('v|verb|c|livre|-|-'), 'fr')[0]);
    expect(verb.forms[0].grammar).toStrictEqual({tense: 'infinitive'});
  });

  it('service : mot envoyé sans cookie ni page d\'origine ; réponse en erreur rejetée', async () => {
    const bindings = POMME.map(row => Object.fromEntries(Object.entries(row).filter(([, value]) => value).map(([name, value]) => [name, {value}])));
    const fetched = vi.spyOn(window, 'fetch').mockImplementation(async () => new Response(JSON.stringify({results: {bindings}})));
    try {
      const service = new DictionaryService();
      expect((await service.lookup('pomme', 'fr'))[0].forms).toHaveLength(2);
      const [url, options] = fetched.mock.calls[0];
      expect(new URL(String(url)).searchParams.get('query')).toBe(dictionaryQuery('pomme', 'fr'));
      expect(options).toMatchObject({credentials: 'omit', referrerPolicy: 'no-referrer'});
      fetched.mockImplementation(async () => new Response('', {status: 503}));
      await expect(service.lookup('pomme', 'fr')).rejects.toThrow('503');
    } finally {
      fetched.mockRestore();
    }
  });
});
