import {TestBed} from '@angular/core/testing';
import {isSafeRelativePath, parseCatalog, parseIndex, PictogramCatalogError, PictogramIndex} from './pictogram-catalog';
import {editDistance, keywordScore, matchWords, normalizeWord, searchPictograms} from './pictogram-search';
import {matchVerbForms} from './verb-match';
import {PICTOGRAM_SEARCH_WORKER, PictogramService} from './pictogram.service';
import {OfflineService} from '../pwa/offline.service';

const catalogJson = {
  format: 'augcom-pictogrammes', version: 1, createdAt: '2026-12-14T00:00:00.000Z',
  libraries: [{
    id: 'essai', name: 'Essai', attribution: 'Auteur', license: {name: 'CC0 1.0', url: 'https://example.org/cc0'},
    url: 'https://example.org', languages: ['fr', 'en'], count: 3, commercialUse: true,
  }],
};

const index: PictogramIndex = {
  library: 'essai',
  entries: [
    {path: 'soleil.svg', keywords: {fr: ['soleil', 'été'], en: ['sun']}},
    {path: 'eleve.svg', keywords: {fr: ['Élève', 'école']}},
    {path: 'tournesol.svg', keywords: {fr: ['tournesol', 'fleur de soleil']}},
    {path: 'sole.svg', keywords: {fr: ['sole', 'poisson']}},
  ],
};

describe('Recherche de pictogrammes', () => {
  it('normalisation : minuscules, sans accents, espaces pour les soulignés', () => {
    expect(normalizeWord('  Éléphant_Rose ')).toBe('elephant rose');
  });

  it('distance d\'édition bornée', () => {
    expect(editDistance('soleil', 'soleil', 2)).toBe(0);
    expect(editDistance('solei', 'soleil', 2)).toBe(1);
    expect(editDistance('chat', 'chien', 1)).toBe(2);
    expect(editDistance('soliel', 'soleil', 2)).toBe(1);
  });

  it('ordre de pertinence : identique, début, début d\'un mot, contient, faute de frappe', () => {
    expect(keywordScore('soleil', 'soleil')).toBe(0);
    expect(keywordScore('sol', 'soleil')).toBeLessThan(2);
    expect(keywordScore('soleil', 'fleur de soleil')).toBe(2);
    expect(keywordScore('nesol', 'tournesol')).toBe(3);
    expect(keywordScore('soliel', 'soleil')).toBe(11);
    expect(keywordScore('xyz', 'soleil')).toBeNull();
  });

  it('cherche dans la langue demandée, sans accents, une fois par image, du plus au moins pertinent', () => {
    expect(searchPictograms([index], 'soleil', 'fr').map(match => match.path)).toStrictEqual(['soleil.svg', 'tournesol.svg']);
    expect(searchPictograms([index], 'eleve', 'fr').map(match => match.keyword)).toStrictEqual(['Élève']);
    expect(searchPictograms([index], 'sun', 'en').map(match => match.path)).toStrictEqual(['soleil.svg']);
    expect(searchPictograms([index], 'sole', 'fr')[0].path).toBe('sole.svg');
  });

  it('bibliothèque sans la langue demandée : tous ses mots-clés servent ; limite respectée ; recherche vide', () => {
    expect(searchPictograms([index], 'ecole', 'en').map(match => match.path)).toStrictEqual(['eleve.svg']);
    expect(searchPictograms([index], 's', 'fr', 2)).toHaveLength(2);
    expect(searchPictograms([index], '   ', 'fr')).toStrictEqual([]);
  });
});

describe('Pictogramme d\'une liste de mots', () => {
  it('mot identique seulement, accents et majuscules ignorés ; mot inconnu absent', () => {
    const found = matchWords([index], ['Soleil', 'eleve', 'sol', 'camion'], 'fr');
    expect([...found].map(([word, match]) => [word, match.path])).toEqual([['Soleil', 'soleil.svg'], ['eleve', 'eleve.svg']]);
  });

  it('première bibliothèque d\'abord, puis l\'image dont c\'est le mot-clé principal', () => {
    const first: PictogramIndex = {library: 'a', entries: [
      {path: 'secondaire.svg', keywords: {fr: ['plage', 'mer']}}, {path: 'principal.svg', keywords: {fr: ['mer']}},
    ]};
    const second: PictogramIndex = {library: 'b', entries: [{path: 'mer.svg', keywords: {fr: ['mer']}}, {path: 'lac.svg', keywords: {fr: ['lac']}}]};
    const found = matchWords([first, second], ['mer', 'lac'], 'fr');
    expect(found.get('mer')).toMatchObject({library: 'a', path: 'principal.svg'});
    expect(found.get('lac')).toMatchObject({library: 'b', path: 'lac.svg'});
  });
});

describe('Mots-clés français traduits de l\'anglais', () => {
  const translated: PictogramIndex = {library: 'm', entries: [
    {path: 'mangeoire.svg', keywords: {en: ['manger'], fr: ['manger']}},
    {path: 'manger.svg', keywords: {en: ['eat , to'], fr: ['manger']}},
    {path: 'a.svg', keywords: {en: ['A', 'letter'], fr: ['une', 'lettre']}},
    {path: 'b.svg', keywords: {en: ['b'], fr: ['b']}},
    {path: 'sport.svg', keywords: {en: ['sport'], fr: ['sport']}},
  ]};

  it('écarte les faux amis, garde les mots communs aux deux langues', () => {
    const found = matchWords([translated], ['manger', 'une', 'b', 'sport'], 'fr');
    expect([...found].map(([word, match]) => [word, match.path])).toEqual([['manger', 'manger.svg'], ['b', 'b.svg'], ['sport', 'sport.svg']]);
    expect(matchWords([translated], ['manger'], 'en').get('manger')!.path).toBe('mangeoire.svg');
  });
});

describe('Pictogramme de l\'infinitif', () => {
  const verbs = (...keywords: string[]): PictogramIndex => ({library: 'v', entries: keywords.map(word => ({path: `${word}.svg`, keywords: {fr: [word]}}))});
  const found = (keywords: string[], words: string[]) =>
    Object.fromEntries([...matchVerbForms([verbs(...keywords)], words)].map(([word, match]) => [word, match.path]));

  it('présent, imparfait et futur, majuscules ignorées, verbe suivi d\'autres mots', () => {
    expect(found(['manger', 'vouloir', 'faire du vélo'], ['Mange', 'voulais', 'mangerons', 'fais du vélo', 'court']))
      .toEqual({Mange: 'manger.svg', voulais: 'vouloir.svg', mangerons: 'manger.svg', 'fais du vélo': 'faire du vélo.svg'});
  });

  it('forme de plusieurs verbes laissée de côté, sauf « suis » (être)', () => {
    expect(found(['coudre', 'être', 'suivre', 'ravir', 'peindre', 'peigner'], ['suis', 'peignent'])).toEqual({suis: 'être.svg'});
    expect(found(['suivre'], ['suis'])).toEqual({});
  });

  it('accents respectés, lettre seule et noms en « -er » ignorés', () => {
    expect(found(['avoir', 'cher', 'foyer'], ['a', 'à', 'às', 'chez', 'foie'])).toEqual({});
  });
});

describe('Catalogue du paquet de pictogrammes', () => {
  it('catalogue valide lu tel quel', () => {
    expect(parseCatalog(catalogJson)).toStrictEqual(catalogJson);
  });

  it('refuse un autre format, une version plus récente, un dossier dangereux', () => {
    expect(() => parseCatalog({...catalogJson, format: 'autre'})).toThrow(PictogramCatalogError);
    expect(() => parseCatalog({...catalogJson, version: 2})).toThrow('plus récente');
    expect(() => parseCatalog({...catalogJson, libraries: [{...catalogJson.libraries[0], id: '../secret'}]})).toThrow('nom de dossier');
  });

  it('chemins sûrs uniquement', () => {
    expect(isSafeRelativePath('EN-symbols/a.svg')).toBe(true);
    for (const path of ['', '/etc/passwd', '../a.png', 'a/../../b.png', 'https://x.org/a.png', 'a\\b.png', 'a//b.png']) {
      expect(isSafeRelativePath(path), path).toBe(false);
    }
  });

  it('index : entrées mal formées ignorées, mots vides retirés', () => {
    const parsed = parseIndex({entries: [
      {path: 'a.png', keywords: {fr: ['a', '', 3]}},
      {path: '../b.png', keywords: {fr: ['b']}},
      {path: 'c.png'},
      'texte',
    ]}, 'essai');
    expect(parsed).toStrictEqual({library: 'essai', entries: [{path: 'a.png', keywords: {fr: ['a']}}]});
  });
});

describe('PictogramService (sans worker)', () => {
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [{provide: PICTOGRAM_SEARCH_WORKER, useValue: () => null}]});
    fetchMock = vi.fn<typeof fetch>();
    vi.spyOn(window, 'fetch').mockImplementation(fetchMock);
  });

  afterEach(() => vi.restoreAllMocks());

  it('sans paquet installé : état « missing », recherche vide', async () => {
    fetchMock.mockResolvedValue(new Response('', {status: 404}));
    const service = TestBed.inject(PictogramService);
    await service.load();
    expect(service.state()).toBe('missing');
    expect(await service.search('soleil', 'fr')).toStrictEqual([]);
  });

  it('paquet installé : catalogue lu une fois, index chargé à la première recherche seulement', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/pictogrammes/catalogue.json')) return Response.json(catalogJson);
      if (url.endsWith('/pictogrammes/essai/index.json')) return Response.json(index);
      return new Response('', {status: 404});
    });
    const service = TestBed.inject(PictogramService);
    await service.load();
    await service.load();
    expect(service.state()).toBe('installed');
    expect(service.catalog()?.libraries.map(library => library.id)).toStrictEqual(['essai']);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const matches = await service.search('soleil', 'fr');
    expect(matches.map(match => match.path)).toStrictEqual(['soleil.svg', 'tournesol.svg']);
    await service.search('sole', 'fr');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(service.url('essai/soleil.svg')).toBe(new URL('pictogrammes/essai/soleil.svg', document.baseURI).href);
  });

  it('liste de mots : la bibliothèque préférée passe avant les autres, qui complètent', async () => {
    const entries = (library: string, words: string[]) => ({library, entries: words.map(word => ({path: `${word}.svg`, keywords: {fr: [word]}}))});
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/catalogue.json')) {
        return Response.json({...catalogJson, libraries: ['a', 'b'].map(id => ({...catalogJson.libraries[0], id}))});
      }
      return Response.json(url.includes('/a/') ? entries('a', ['soleil', 'pluie']) : entries('b', ['soleil']));
    });
    const service = TestBed.inject(PictogramService);
    const libraries = async (preferred: string | null) => {
      const {words} = await service.match(['soleil', 'pluie'], 'fr', preferred);
      return [words.get('soleil')!.library, words.get('pluie')!.library];
    };
    expect(await libraries(null)).toStrictEqual(['a', 'a']);
    expect(await libraries('b')).toStrictEqual(['b', 'a']);
  });

  it('retrouve un pictogramme par le nom de son fichier', async () => {
    fetchMock.mockImplementation(async (input: RequestInfo | URL) => Response.json(String(input).endsWith('/catalogue.json') ? catalogJson : index));
    const service = TestBed.inject(PictogramService);
    const found = await service.findFiles(['soleil', 'absent']);
    expect([...found].map(([name, match]) => [name, match.library, match.path])).toStrictEqual([['soleil', 'essai', 'soleil.svg']]);
    expect((await service.findFiles([])).size).toBe(0);
  });

  it('catalogue abîmé : état « error »', async () => {
    fetchMock.mockResolvedValue(Response.json({format: 'autre'}));
    const service = TestBed.inject(PictogramService);
    await service.load();
    expect(service.state()).toBe('error');
    expect(service.error()).toBeInstanceOf(PictogramCatalogError);
  });
});

describe('OfflineService', () => {
  it('désactivé en développement et dans les tests : aucun service worker enregistré', async () => {
    const register = vi.spyOn(navigator.serviceWorker, 'register');
    const offline = TestBed.inject(OfflineService);
    await offline.register(false);
    expect(offline.state()).toBe('disabled');
    expect(register).not.toHaveBeenCalled();
    expect(await offline.cachePictograms(['https://example.org/a.png'])).toBe(0);
    vi.restoreAllMocks();
  });

  it('paquet absent : peu d\'images demandées, jamais deux fois la même', async () => {
    const offline = TestBed.inject(OfflineService);
    (offline as unknown as {stateSignal: {set(state: string): void}}).stateSignal.set('ready');
    const cache = {keys: async () => [new Request('https://example.org/0.png')], put: vi.fn()};
    vi.spyOn(caches, 'open').mockResolvedValue(cache as unknown as Cache);
    const request = vi.spyOn(window, 'fetch').mockImplementation(async () => new Response('', {status: 404}));
    const urls = Array.from({length: 100}, (_, i) => `https://example.org/${i}.png`);
    expect(await offline.cachePictograms(urls)).toBe(0);
    expect(request).toHaveBeenCalledTimes(20);
    request.mockImplementation(async () => new Response('image'));
    expect(await offline.cachePictograms(urls)).toBe(79);
    const asked = request.mock.calls.map(([url]) => url);
    expect(new Set(asked).size).toBe(asked.length);
    expect(asked).not.toContain('https://example.org/0.png');
    vi.restoreAllMocks();
  });
});
