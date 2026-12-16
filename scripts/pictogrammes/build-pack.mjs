/**
 * Construit le paquet de pictogrammes d'AugCom 2.0 à partir des bibliothèques de la v1
 * (dossier `libs/` et leurs index JSON, gardés hors du dépôt), d'après `scripts/pictogrammes/libraries.json`.
 *
 * Résultat (dossier `pictogrammes/` à décompresser à côté d'AugCom) :
 *   catalogue.json, LICENCES.md, <bibliothèque>/index.json et les images.
 * Seules les images présentes à la fois dans l'index et sur le disque sont reprises ; les
 * écarts sont signalés. Une image déjà copiée (même taille) n'est pas recopiée.
 *
 * Usage :
 *   node scripts/pictogrammes/build-pack.mjs [--source ../../AugCom-pictogrammes]
 *       [--out dist/paquet-pictogrammes/pictogrammes] [--libs id1,id2] [--dry-run]
 * --dry-run : vérifie les sources et affiche le bilan sans rien écrire.
 */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const dryRun = args.includes('--dry-run');
const source = path.resolve(root, option('source', '../../AugCom-pictogrammes'));
const out = path.resolve(root, option('out', 'dist/paquet-pictogrammes/pictogrammes'));
const wanted = option('libs', '')?.split(',').filter(Boolean);
const config = JSON.parse(fs.readFileSync(path.join(root, 'scripts', 'pictogrammes', 'libraries.json'), 'utf8'));

if (!fs.existsSync(path.join(source, 'libs'))) {
  console.error(`Bibliothèques de pictogrammes introuvables dans ${source} : indiquer leur dossier avec --source (voir docs/developpeur/PICTOGRAMMES.md).`);
  process.exit(1);
}

const readJson = file => JSON.parse(fs.readFileSync(path.join(source, file), 'utf8').replace(/^﻿/, ''));
const clean = words => [...new Set(words.map(word => String(word).replace(/_/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean))];
const lettersOf = text => new Set(text.toLowerCase().match(/[a-z]+/g) ?? []);

/** Entrées d'index `{path, keywords}` d'une bibliothèque, selon le format de son index v1. */
function entriesOf(library) {
  const index = library.index;
  if (index.kind === 'dictionary') {
    // Format LifeCompanion : images [{id, nm, kws: {fr: [...], en: [...]}}], fichier <id>.<ext>.
    const dictionary = readJson(index.file);
    return dictionary.images.map(image => ({
      path: `${image.id}.${dictionary.imageExtension ?? 'png'}`,
      keywords: Object.fromEntries(Object.entries(image.kws ?? {}).map(([language, words]) =>
        [language, clean(language === 'fr' && image.nm ? [image.nm, ...words] : words)])),
    }));
  }
  if (index.kind === 'word-list') {
    // Liste de noms de fichiers (« lire_1 » → lire_1.png, mot-clé « lire »).
    return readJson(index.file)[0].wordList.map(word => ({
      path: `${word}.${index.extension}`,
      keywords: {[index.language]: clean([String(word).replace(/_\d+$/, '')])},
    }));
  }
  if (index.kind === 'mulberry-svg') {
    // symbol-info.json (anglais) ; mots-clés français repris de l'index LifeCompanion, rangé
    // dans le même ordre (vérifié entrée par entrée : le nom anglais doit correspondre).
    const info = readJson(index.info);
    const french = readJson(index.french).images;
    return info.map((symbol, i) => {
      const keywords = {en: clean([symbol.symbol, ...String(symbol.tags ?? '').split(' ')])};
      const twin = french[i];
      const twinName = twin?.kws?.en?.[0];
      if (twinName && [...lettersOf(twinName)].every(word => lettersOf(symbol.symbol).has(word)) && twin.kws.fr) {
        keywords.fr = clean([twin.nm, ...twin.kws.fr]);
      }
      return {path: `EN-symbols/${symbol.symbol}.svg`, keywords};
    });
  }
  throw new Error(`${library.id} : type d'index inconnu (${index.kind})`);
}

const libraries = config.libraries.filter(library => !wanted?.length || wanted.includes(library.id));
if (wanted?.length && libraries.length !== wanted.length) {
  console.error(`Bibliothèque inconnue parmi : ${wanted.join(', ')}`);
  process.exit(1);
}

const catalog = {format: 'augcom-pictogrammes', version: 1, createdAt: new Date().toISOString(), libraries: []};
let totalBytes = 0;
let copied = 0;
for (const library of libraries) {
  const folder = path.join(source, library.source);
  const entries = entriesOf(library);
  // Plusieurs entrées pour la même image : mots-clés fusionnés.
  const byPath = new Map();
  for (const entry of entries) {
    const known = byPath.get(entry.path);
    if (!known) {
      byPath.set(entry.path, {path: entry.path, keywords: {...entry.keywords}});
      continue;
    }
    for (const [language, words] of Object.entries(entry.keywords)) {
      known.keywords[language] = clean([...(known.keywords[language] ?? []), ...words]);
    }
  }
  const present = [];
  let missing = 0;
  // Fichiers vides (plus de 3 000 dans la v1) : annoncés, ils prendraient la place d'une image d'une autre bibliothèque.
  let empty = 0;
  for (const entry of byPath.values()) {
    const stats = fs.statSync(path.join(folder, entry.path), {throwIfNoEntry: false});
    if (!stats) missing++;
    else if (stats.size === 0) empty++;
    else present.push(entry);
  }
  const duplicates = entries.length - byPath.size;
  const languages = [...new Set(present.flatMap(entry => Object.keys(entry.keywords)))].sort();
  console.log(`${library.id} : ${present.length} images${missing ? `, ${missing} absentes du disque (ignorées)` : ''}${empty ? `, ${empty} vides (ignorées)` : ''}`
    + `${duplicates ? `, ${duplicates} entrées en double (fusionnées)` : ''}, mots-clés ${languages.join('/')}`
    + (library.toConfirm ? ' — LICENCE À CONFIRMER avant publication' : ''));
  catalog.libraries.push({
    id: library.id, name: library.name, attribution: library.attribution, license: library.license,
    url: library.url, languages, count: present.length, commercialUse: library.commercialUse,
  });
  for (const entry of present) totalBytes += fs.statSync(path.join(folder, entry.path)).size;
  if (dryRun) continue;

  const target = path.join(out, library.id);
  fs.mkdirSync(target, {recursive: true});
  for (const entry of present) {
    const from = path.join(folder, entry.path);
    const to = path.join(target, entry.path);
    if (fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size) continue;
    fs.mkdirSync(path.dirname(to), {recursive: true});
    fs.copyFileSync(from, to);
    copied++;
  }
  fs.writeFileSync(path.join(target, 'index.json'), JSON.stringify({library: library.id, entries: present}));
}

console.log(`Total : ${catalog.libraries.reduce((sum, library) => sum + library.count, 0)} images, ${(totalBytes / 1024 / 1024).toFixed(0)} Mo.`);
if (dryRun) {
  console.log('--dry-run : rien n\'a été écrit.');
} else {
  fs.writeFileSync(path.join(out, 'catalogue.json'), JSON.stringify(catalog, null, 2));
  fs.writeFileSync(path.join(out, 'LICENCES.md'), [
    '# Licences des pictogrammes d\'AugCom',
    '',
    'Ce paquet regroupe des bibliothèques de pictogrammes d\'auteurs différents. Chacune garde sa propre licence,',
    'indépendante de celle d\'AugCom (GNU GPL v3). Les grilles qui utilisent ces pictogrammes doivent respecter',
    'leur licence (mention de l\'auteur, usage non commercial, partage dans les mêmes conditions selon le cas).',
    '',
    ...catalog.libraries.flatMap(library => [
      `## ${library.name} (\`${library.id}\`)`,
      '',
      `- ${library.count} images`,
      `- Licence : [${library.license.name}](${library.license.url})${library.commercialUse ? '' : ' — pas d\'usage commercial'}`,
      `- Mention : ${library.attribution}`,
      `- Site : ${library.url}`,
      '',
    ]),
  ].join('\n'));
  console.log(`Paquet écrit dans ${out} (${copied} images copiées).`);
}
