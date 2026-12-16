/**
 * Écrit `sw.js` dans le dossier du build (après `ng build`) à partir de
 * `scripts/service-worker.template.js` : liste des fichiers à mettre en cache et numéro de
 * version (empreinte de leur contenu ; le navigateur installe un nouveau service worker
 * dès que ce numéro change).
 *
 * Le paquet de pictogrammes (`pictogrammes/`), s'il est présent, n'est pas mis en cache
 * d'avance : ses images le sont à leur premier affichage.
 *
 * Usage : node scripts/generate-service-worker.mjs [dossier du build]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.resolve(process.argv[2] ?? path.join(root, 'dist', 'AugCom', 'browser'));
const EXCLUDED = [/^pictogrammes\//, /^sw\.js$/, /\.map$/];

function listFiles(dir, prefix = '') {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const relative = prefix + entry.name;
    return entry.isDirectory() ? listFiles(path.join(dir, entry.name), relative + '/') : [relative];
  });
}

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error(`Build introuvable : ${dist} (lancer d'abord ng build)`);
  process.exit(1);
}
const files = listFiles(dist).filter(file => !EXCLUDED.some(pattern => pattern.test(file))).sort();
const hash = crypto.createHash('sha256');
for (const file of files) {
  hash.update(file).update(fs.readFileSync(path.join(dist, file)));
}
const version = hash.digest('hex').slice(0, 16);
const template = fs.readFileSync(path.join(root, 'scripts', 'service-worker.template.js'), 'utf8');
const output = template.replace('__VERSION__', version).replace('__PRECACHE__', JSON.stringify(['./', ...files], null, 2));
fs.writeFileSync(path.join(dist, 'sw.js'), output);
const size = files.reduce((total, file) => total + fs.statSync(path.join(dist, file)).size, 0);
console.log(`sw.js écrit : version ${version}, ${files.length} fichiers mis en cache (${(size / 1024).toFixed(0)} Ko).`);
