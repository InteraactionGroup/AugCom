/**
 * Conjugaison française (présent, imparfait, futur de l'indicatif), sans réseau.
 *
 * Verbes en -er et verbes réguliers en -ir et -dre par règles ; les autres par la table des
 * modèles irréguliers. Un verbe qui ne suit aucun modèle connu n'est pas conjugué : rien
 * n'est deviné. Formes vérifiées avec les tableaux du Wiktionnaire (voir MODERNISATION.md).
 *
 * Choix d'orthographe : « je paie » (et non « paye »), « je cèderai » et « il épèle »
 * (rectifications de 1990), mais « il appelle » et « il jette ».
 */

/** je, tu, il, nous, vous, ils ; `null` : forme qui n'existe pas (« falloir », « pleuvoir »). */
export type SixForms = (string | null)[];

export interface Conjugation {
  present: SixForms;
  imperfect: SixForms;
  future: SixForms;
}

/** Présent, radical du futur (avec son « r »), et radical de l'imparfait s'il ne vient pas de « nous ». */
interface Model {
  present: SixForms;
  future: string;
  imperfect?: string;
}

const IMPERFECT = ['ais', 'ais', 'ait', 'ions', 'iez', 'aient'];
const FUTURE = ['ai', 'as', 'a', 'ons', 'ez', 'ont'];

/**
 * Modèles irréguliers : fin de l'infinitif → présent (six formes) et radical du futur. Ce qui
 * précède est gardé (« revenir » = « re » + « venir »). La fin la plus longue l'emporte :
 * « devoir » avant « voir ». Avec `only`, le modèle ne vaut que pour ces verbes
 * (« répartir » et « asservir » sont réguliers).
 */
const IRREGULAR: Record<string, {present: string; future: string; imperfect?: string; only?: string}> = {
  être: {present: 'suis es est sommes êtes sont', future: 'ser', imperfect: 'ét', only: 'être'},
  avoir: {present: 'ai as a avons avez ont', future: 'aur', only: 'avoir'},
  aller: {present: 'vais vas va allons allez vont', future: 'ir', only: 'aller'},
  envoyer: {present: 'envoie envoies envoie envoyons envoyez envoient', future: 'enverr', only: 'envoyer renvoyer'},
  faire: {present: 'fais fais fait faisons faites font', future: 'fer'},
  dire: {present: 'dis dis dit disons disez disent', future: 'dir', only: 'contredire interdire prédire médire dédire'},
  redire: {present: 'redis redis redit redisons redites redisent', future: 'redir', only: 'redire'},
  maudire: {present: 'maudis maudis maudit maudissons maudissez maudissent', future: 'maudir', only: 'maudire'},

  // -oir
  voir: {present: 'vois vois voit voyons voyez voient', future: 'verr', only: 'voir revoir entrevoir'},
  prévoir: {present: 'prévois prévois prévoit prévoyons prévoyez prévoient', future: 'prévoir', only: 'prévoir'},
  pouvoir: {present: 'peux peux peut pouvons pouvez peuvent', future: 'pourr', only: 'pouvoir'},
  vouloir: {present: 'veux veux veut voulons voulez veulent', future: 'voudr', only: 'vouloir'},
  devoir: {present: 'dois dois doit devons devez doivent', future: 'devr', only: 'devoir'},
  savoir: {present: 'sais sais sait savons savez savent', future: 'saur', only: 'savoir'},
  cevoir: {present: 'çois çois çoit cevons cevez çoivent', future: 'cevr'},
  valoir: {present: 'vaux vaux vaut valons valez valent', future: 'vaudr', only: 'valoir équivaloir'},
  falloir: {present: '- - faut - - -', future: 'faudr', imperfect: 'fall', only: 'falloir'},
  pleuvoir: {present: '- - pleut - - -', future: 'pleuvr', imperfect: 'pleuv', only: 'pleuvoir'},
  mouvoir: {present: 'meus meus meut mouvons mouvez meuvent', future: 'mouvr', only: 'émouvoir promouvoir'},
  asseoir: {present: 'assieds assieds assied asseyons asseyez asseyent', future: 'assiér', only: 'asseoir rasseoir'},

  // -ir
  venir: {present: 'viens viens vient venons venez viennent', future: 'viendr'},
  tenir: {present: 'tiens tiens tient tenons tenez tiennent', future: 'tiendr'},
  partir: {present: 'pars pars part partons partez partent', future: 'partir', only: 'partir repartir départir'},
  sortir: {present: 'sors sors sort sortons sortez sortent', future: 'sortir', only: 'sortir ressortir'},
  sentir: {present: 'sens sens sent sentons sentez sentent', future: 'sentir'},
  mentir: {present: 'mens mens ment mentons mentez mentent', future: 'mentir', only: 'mentir démentir'},
  dormir: {present: 'dors dors dort dormons dormez dorment', future: 'dormir'},
  servir: {present: 'sers sers sert servons servez servent', future: 'servir', only: 'servir desservir resservir'},
  courir: {present: 'cours cours court courons courez courent', future: 'courr'},
  mourir: {present: 'meurs meurs meurt mourons mourez meurent', future: 'mourr', only: 'mourir'},
  ouvrir: {present: 'ouvre ouvres ouvre ouvrons ouvrez ouvrent', future: 'ouvrir'},
  offrir: {present: 'offre offres offre offrons offrez offrent', future: 'offrir', only: 'offrir'},
  souffrir: {present: 'souffre souffres souffre souffrons souffrez souffrent', future: 'souffrir', only: 'souffrir'},
  cueillir: {present: 'cueille cueilles cueille cueillons cueillez cueillent', future: 'cueiller'},
  assaillir: {present: 'assaille assailles assaille assaillons assaillez assaillent', future: 'assaillir', only: 'assaillir'},
  tressaillir: {present: 'tressaille tressailles tressaille tressaillons tressaillez tressaillent', future: 'tressaillir', only: 'tressaillir'},
  bouillir: {present: 'bous bous bout bouillons bouillez bouillent', future: 'bouillir', only: 'bouillir'},
  fuir: {present: 'fuis fuis fuit fuyons fuyez fuient', future: 'fuir', only: 'fuir enfuir'},
  vêtir: {present: 'vêts vêts vêt vêtons vêtez vêtent', future: 'vêtir'},
  quérir: {present: 'quiers quiers quiert quérons quérez quièrent', future: 'querr', only: 'acquérir conquérir requérir'},
  haïr: {present: 'hais hais hait haïssons haïssez haïssent', future: 'haïr', only: 'haïr'},

  // -re
  prendre: {present: 'prends prends prend prenons prenez prennent', future: 'prendr'},
  mettre: {present: 'mets mets met mettons mettez mettent', future: 'mettr'},
  battre: {present: 'bats bats bat battons battez battent', future: 'battr'},
  boire: {present: 'bois bois boit buvons buvez boivent', future: 'boir', only: 'boire'},
  croire: {present: 'crois crois croit croyons croyez croient', future: 'croir', only: 'croire'},
  lire: {present: 'lis lis lit lisons lisez lisent', future: 'lir', only: 'lire relire élire réélire'},
  crire: {present: 'cris cris crit crivons crivez crivent', future: 'crir'},
  rire: {present: 'ris ris rit rions riez rient', future: 'rir', only: 'rire sourire'},
  suivre: {present: 'suis suis suit suivons suivez suivent', future: 'suivr'},
  vivre: {present: 'vis vis vit vivons vivez vivent', future: 'vivr', only: 'vivre revivre survivre'},
  connaître: {present: 'connais connais connaît connaissons connaissez connaissent', future: 'connaîtr'},
  connaitre: {present: 'connais connais connait connaissons connaissez connaissent', future: 'connaitr'},
  paraître: {present: 'parais parais paraît paraissons paraissez paraissent', future: 'paraîtr'},
  paraitre: {present: 'parais parais parait paraissons paraissez paraissent', future: 'paraitr'},
  naître: {present: 'nais nais naît naissons naissez naissent', future: 'naîtr', only: 'naître renaître'},
  naitre: {present: 'nais nais nait naissons naissez naissent', future: 'naitr', only: 'naitre renaitre'},
  plaire: {present: 'plais plais plaît plaisons plaisez plaisent', future: 'plair'},
  taire: {present: 'tais tais tait taisons taisez taisent', future: 'tair', only: 'taire'},
  traire: {present: 'trais trais trait trayons trayez traient', future: 'trair'},
  conclure: {present: 'conclus conclus conclut concluons concluez concluent', future: 'conclur', only: 'conclure'},
  exclure: {present: 'exclus exclus exclut excluons excluez excluent', future: 'exclur', only: 'exclure'},
  inclure: {present: 'inclus inclus inclut incluons incluez incluent', future: 'inclur', only: 'inclure'},
  vaincre: {present: 'vaincs vaincs vainc vainquons vainquez vainquent', future: 'vaincr'},
  suffire: {present: 'suffis suffis suffit suffisons suffisez suffisent', future: 'suffir', only: 'suffire'},
  soudre: {present: 'sous sous sout solvons solvez solvent', future: 'soudr', only: 'résoudre dissoudre absoudre'},
  coudre: {present: 'couds couds coud cousons cousez cousent', future: 'coudr', only: 'coudre recoudre'},
  moudre: {present: 'mouds mouds moud moulons moulez moulent', future: 'moudr', only: 'moudre'},
  rompre: {present: 'romps romps rompt rompons rompez rompent', future: 'rompr'},
  aindre: {present: 'ains ains aint aignons aignez aignent', future: 'aindr'},
  eindre: {present: 'eins eins eint eignons eignez eignent', future: 'eindr'},
  oindre: {present: 'oins oins oint oignons oignez oignent', future: 'oindr'},
  duire: {present: 'duis duis duit duisons duisez duisent', future: 'duir'},
  cuire: {present: 'cuis cuis cuit cuisons cuisez cuisent', future: 'cuir'},
  truire: {present: 'truis truis truit truisons truisez truisent', future: 'truir'},
  nuire: {present: 'nuis nuis nuit nuisons nuisez nuisent', future: 'nuir', only: 'nuire'},
};
// « dire » et « vous dites », à part des composés en « vous …disez ».
const DIRE = {present: 'dis dis dit disons dites disent', future: 'dir'};

/** Du troisième groupe (ou défectifs) sans modèle ici : à ne pas conjuguer comme « finir ». */
const NOT_LIKE_FINIR = /(saillir|faillir|gésir|férir|quérir|ouïr|oir)$/;

/**
 * Conjugue un verbe à l'infinitif, suivi ou non d'autres mots (« faire du vélo »). Rend
 * `null` si le verbe n'est pas connu, n'est pas à l'infinitif ou est pronominal.
 */
export function conjugate(text: string): Conjugation | null {
  const [infinitive, ...rest] = text.trim().toLowerCase().normalize('NFC').split(/\s+/);
  // Lettres seulement : « s'habiller » demanderait aussi d'accorder le pronom.
  if (!/^\p{L}+$/u.test(infinitive)) return null;
  const model = irregular(infinitive) ?? regular(infinitive);
  if (!model) return null;

  const end = rest.length ? ` ${rest.join(' ')}` : '';
  const exists = (i: number) => model.present[i] !== null;
  const complete = (forms: SixForms) => forms.map(form => (form === null ? null : form + end));
  return {
    present: complete(model.present),
    imperfect: complete(IMPERFECT.map((ending, i) => (exists(i) ? imperfectStem(model, ending) + ending : null))),
    future: complete(FUTURE.map((ending, i) => (exists(i) ? model.future + ending : null))),
  };
}

/** « mangeais » mais « mangions », « plaçais » mais « placions ». */
function imperfectStem({imperfect, present}: Model, ending: string): string {
  const stem = imperfect ?? present[3]!.replace(/ons$/, '');
  return ending.startsWith('i') ? stem.replace(/ge$/, 'g').replace(/ç$/, 'c') : stem;
}

function irregular(infinitive: string): Model | null {
  if (infinitive === 'dire') return {present: DIRE.present.split(' '), future: DIRE.future};
  const end = Object.keys(IRREGULAR)
    .filter(key => infinitive.endsWith(key) && (IRREGULAR[key].only?.split(' ').includes(infinitive) ?? true))
    .sort((a, b) => b.length - a.length)[0];
  if (!end) return null;
  const {present, future, imperfect} = IRREGULAR[end];
  const start = infinitive.slice(0, -end.length);
  return {
    present: present.split(' ').map(form => (form === '-' ? null : start + form)),
    future: start + future,
    imperfect: imperfect && start + imperfect,
  };
}

function regular(infinitive: string): Model | null {
  const stem = infinitive.slice(0, -2);
  if (stem.length < 2) return null;
  if (infinitive.endsWith('er')) return firstGroup(stem);
  if (infinitive.endsWith('ir') && !NOT_LIKE_FINIR.test(infinitive)) {
    return {present: ['is', 'is', 'it', 'issons', 'issez', 'issent'].map(ending => stem + ending), future: infinitive};
  }
  // rendre, répandre, répondre, perdre, mordre (« prendre » et « peindre » sont dans la table).
  if (/([ae]n|on|[eo]r)dre$/.test(infinitive)) {
    return {present: ['s', 's', '', 'ons', 'ez', 'ent'].map(ending => stem + ending), future: infinitive.slice(0, -1)};
  }
  return null;
}

function firstGroup(stem: string): Model {
  /** Radical devant un e muet : je, tu, il, ils et futur. */
  let silent = stem;
  if (/(appel|jet)$/.test(stem)) silent = stem + stem.slice(-1);
  else if (/[aou]y$/.test(stem)) silent = stem.slice(0, -1) + 'i';
  else if (/[eé]([bcdfghjklmnpqrstvwxz]|[bcdfgptv][rl]|ch|gn|[gq]u)$/.test(stem)) silent = stem.replace(/[eé]([^eé]+)$/, 'è$1');
  // ç et e gardent le son devant « ons » : plaçons, mangeons.
  const we = stem.replace(/c$/, 'ç').replace(/g$/, 'ge');
  return {
    present: [`${silent}e`, `${silent}es`, `${silent}e`, `${we}ons`, `${stem}ez`, `${silent}ent`],
    future: `${silent}er`,
  };
}
