/**
 * Tests de bout en bout de l'application construite, sans autre dépendance npm que sql.js (fichier d'essai TD Snap).
 *
 * - l'application de production (`dist/AugCom/browser`, produite par `npm run build`)
 *   est servie par un petit serveur HTTP local ;
 * - Chrome et Edge sont pilotés par le protocole DevTools, Firefox par WebDriver BiDi
 *   (WebSocket natif de Node ≥ 22) ;
 * - chaque navigateur démarre avec un profil temporaire, supprimé à la fin : les données
 *   de l'utilisateur ne sont jamais lues ni modifiées.
 *
 * Pilotes repris de GazePlay-Eval (e2e/e2e-smoke.mjs).
 *
 * Usage : `npm run e2e` (Chrome, Edge et Firefox trouvés sur la machine)
 *         `node e2e/e2e-smoke.mjs chrome firefox`
 * Emplacements des navigateurs remplaçables par CHROME_BIN, EDGE_BIN et FIREFOX_BIN.
 * Code de sortie 1 si une vérification échoue ou si un navigateur demandé est introuvable.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import {spawn, spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import initSqlJs from 'sql.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist', 'AugCom', 'browser');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// ─── Navigateurs ─────────────────────────────────────────────────────────────

const CANDIDATES = {
  chrome: {
    env: 'CHROME_BIN',
    win32: ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'],
    darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    linux: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'],
  },
  edge: {
    env: 'EDGE_BIN',
    win32: ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'],
    darwin: ['/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
    linux: ['microsoft-edge', 'microsoft-edge-stable'],
  },
  firefox: {
    env: 'FIREFOX_BIN',
    win32: ['C:\\Program Files\\Mozilla Firefox\\firefox.exe', 'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe'],
    darwin: ['/Applications/Firefox.app/Contents/MacOS/firefox'],
    linux: ['firefox'],
  },
};

/** Exécutable du navigateur, ou `null` s'il n'est pas installé. */
function findBrowser(name) {
  const {env, ...byPlatform} = CANDIDATES[name];
  const candidates = [process.env[env], ...(byPlatform[process.platform] ?? [])].filter(Boolean);
  for (const candidate of candidates) {
    if (path.isAbsolute(candidate)) {
      if (fs.existsSync(candidate)) return candidate;
    } else if (spawnSync(process.platform === 'win32' ? 'where' : 'which', [candidate]).status === 0) {
      return candidate;
    }
  }
  return null;
}

// ─── Serveur statique de l'application construite ────────────────────────────

const TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json'};

/** Mini-paquet de pictogrammes servi sous /pictogrammes/ quand le build n'en contient pas (CI). */
const FIXTURE_PICTOGRAMS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pictogrammes');

/** Touches utilisables par `pressKey` : code DevTools et valeur WebDriver. */
const KEYS = {
  Tab: {code: 'Tab', vk: 9, webdriver: '\uE004'},
  Enter: {code: 'Enter', vk: 13, text: '\r', webdriver: '\uE007'},
  Escape: {code: 'Escape', vk: 27, webdriver: '\uE00C'},
  Home: {code: 'Home', vk: 36, webdriver: '\uE011'},
  End: {code: 'End', vk: 35, webdriver: '\uE010'},
  ArrowLeft: {code: 'ArrowLeft', vk: 37, webdriver: '\uE012'},
  ArrowUp: {code: 'ArrowUp', vk: 38, webdriver: '\uE013'},
  ArrowRight: {code: 'ArrowRight', vk: 39, webdriver: '\uE014'},
  ArrowDown: {code: 'ArrowDown', vk: 40, webdriver: '\uE015'},
};

async function startServer() {
  const missing = [];
  const state = {offline: false};
  const server = http.createServer((req, res) => {
    // « Hors ligne » : connexion coupée sans réponse, comme un réseau absent.
    if (state.offline) {
      req.socket.destroy();
      return;
    }
    const url = decodeURIComponent(req.url.split('?')[0]);
    let root = DIST;
    let file = path.join(DIST, url === '/' ? 'index.html' : url);
    if (url.startsWith('/pictogrammes/') && !fs.existsSync(path.join(DIST, 'pictogrammes', 'catalogue.json'))) {
      root = FIXTURE_PICTOGRAMS;
      file = path.join(FIXTURE_PICTOGRAMS, url.slice('/pictogrammes/'.length));
    }
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      // Le paquet de pictogrammes est distribué à part : son absence (CI) n'est pas une erreur.
      if (!url.startsWith('/pictogrammes/')) missing.push(url);
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return {base: `http://127.0.0.1:${server.address().port}/`, missing, state, close: () => server.close()};
}

// ─── Pilotes (DevTools pour Chrome/Edge, WebDriver BiDi pour Firefox) ─────────

/** Échanges JSON numérotés sur une WebSocket (commandes et événements). */
function rpc(ws) {
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener('message', event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const {resolve, reject} = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(typeof msg.error === 'string' ? `${msg.error}: ${msg.message}` : JSON.stringify(msg.error)));
      else resolve(msg.result);
    } else {
      listeners.forEach(listener => listener(msg));
    }
  });
  return {
    send: (method, params = {}, extra = {}) => new Promise((resolve, reject) => {
      const msgId = ++id;
      pending.set(msgId, {resolve, reject});
      ws.send(JSON.stringify({id: msgId, method, params, ...extra}));
    }),
    on: listener => listeners.push(listener),
  };
}

async function connect(url) {
  for (let attempt = 0; attempt < 150; attempt++) {
    try {
      const ws = new WebSocket(url);
      await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
      return ws;
    } catch {
      await sleep(200);
    }
  }
  throw new Error(`Connexion au navigateur impossible : ${url}`);
}

async function launchChromium(exe, profile) {
  const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    // Navigateur en français : au premier lancement, AugCom prend la langue du navigateur.
    '--lang=fr-FR', '--accept-lang=fr-FR,fr',
    '--no-first-run', '--no-default-browser-check', 'about:blank'], {stdio: 'ignore'});
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 150 && !fs.existsSync(portFile); i++) await sleep(100);
  const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
  const c = rpc(await connect(`ws://127.0.0.1:${port}${wsPath}`));
  const version = (await c.send('Browser.getVersion')).product;
  // Téléchargements (export .zip/.gpSave) enregistrés sans question dans le profil temporaire.
  await c.send('Browser.setDownloadBehavior', {behavior: 'allow', downloadPath: path.join(profile, 'telechargements')});

  async function newPage() {
    const {targetId} = await c.send('Target.createTarget', {url: 'about:blank'});
    const {sessionId} = await c.send('Target.attachToTarget', {targetId, flatten: true});
    const send = (method, params) => c.send(method, params, {sessionId});
    const errors = [];
    let loads = 0;
    c.on(msg => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') {
        const details = msg.params.exceptionDetails;
        errors.push('exception : ' + (details.exception?.description ?? details.text));
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push('console.error : ' + msg.params.args.map(a => a.value ?? a.description).join(' '));
      }
      // Pictogramme absent (paquet distribué à part, non installé en CI) : attendu, voir startServer.
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error'
        && !new URL(msg.params.entry.url ?? 'http://x/', 'http://x/').pathname.startsWith('/pictogrammes/')) {
        errors.push(`journal : ${msg.params.entry.text} ${msg.params.entry.url ?? ''}`);
      }
      if (msg.method === 'Page.loadEventFired') loads++;
    });
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('DOM.enable');
    const waitLoad = async before => { for (let i = 0; i < 200 && loads === before; i++) await sleep(50); };
    return {
      errors,
      async navigate(url) { const before = loads; await send('Page.navigate', {url}); await waitLoad(before); },
      async reload() { const before = loads; await send('Page.reload'); await waitLoad(before); },
      async eval(expression) {
        const r = await send('Runtime.evaluate', {expression, awaitPromise: true, returnByValue: true});
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      viewport: (width, height) => send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: false}),
      /** Touche réelle (Tab, Enter, Escape, Home, End, flèches), éventuellement avec Maj. */
      async pressKey(key, {shift = false} = {}) {
        const k = KEYS[key];
        const modifiers = shift ? 8 : 0;
        if (shift) await send('Input.dispatchKeyEvent', {type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers});
        await send('Input.dispatchKeyEvent', {type: 'keyDown', key, code: k.code, windowsVirtualKeyCode: k.vk, modifiers, ...(k.text ? {text: k.text} : {})});
        await send('Input.dispatchKeyEvent', {type: 'keyUp', key, code: k.code, windowsVirtualKeyCode: k.vk, modifiers});
        if (shift) await send('Input.dispatchKeyEvent', {type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16});
      },
      pressTab() {
        return this.pressKey('Tab');
      },
      /** Déplace la vraie souris : seul moyen de déclencher `:hover`. */
      moveMouse: (x, y) => send('Input.dispatchMouseEvent', {type: 'mouseMoved', x, y}),
      async setFiles(selector, file) {
        const {root} = await send('DOM.getDocument', {depth: 0});
        const {nodeId} = await send('DOM.querySelector', {nodeId: root.nodeId, selector});
        await send('DOM.setFileInputFiles', {nodeId, files: [file]});
      },
    };
  }
  return {version, newPage, close: async () => { proc.kill(); }};
}

async function launchFirefox(exe, profile) {
  const port = 9300 + Math.floor(Math.random() * 600);
  // Téléchargements (export .zip/.gpSave) enregistrés sans question dans le profil temporaire.
  fs.writeFileSync(path.join(profile, 'user.js'), [
    'user_pref("browser.download.folderList", 2);',
    `user_pref("browser.download.dir", ${JSON.stringify(path.join(profile, 'telechargements'))});`,
    'user_pref("browser.download.useDownloadDir", true);',
    'user_pref("browser.download.always_ask_before_handling_new_types", false);',
    'user_pref("browser.download.alwaysOpenPanel", false);',
    // Navigateur en français : au premier lancement, AugCom prend la langue du navigateur.
    'user_pref("intl.accept_languages", "fr-FR, fr");',
  ].join('\n'));
  const proc = spawn(exe, ['-headless', '-no-remote', '-profile', profile, '--remote-debugging-port', String(port)], {stdio: 'ignore'});
  const c = rpc(await connect(`ws://127.0.0.1:${port}/session`));
  const session = await c.send('session.new', {capabilities: {}});
  const version = `Firefox ${session.capabilities.browserVersion}`;
  await c.send('session.subscribe', {events: ['log.entryAdded']});
  const errorsByContext = new Map();
  c.on(msg => {
    // Comme dans Chrome : un pictogramme absent est attendu. Firefox le signale parfois par le service worker.
    if (msg.method === 'log.entryAdded' && msg.params.level === 'error'
      && !/^Failed to load .https?:\/\/[^/]+\/pictogrammes\/.*ServiceWorker/.test(msg.params.text ?? '')) {
      errorsByContext.get(msg.params.source?.context)?.push(`${msg.params.type} : ${msg.params.text}`);
    }
  });

  async function newPage() {
    const {context} = await c.send('browsingContext.create', {type: 'tab'});
    const errors = [];
    errorsByContext.set(context, errors);
    return {
      errors,
      navigate: url => c.send('browsingContext.navigate', {context, url, wait: 'complete'}),
      reload: () => c.send('browsingContext.reload', {context, wait: 'complete'}),
      async eval(expression) {
        const r = await c.send('script.evaluate', {expression, target: {context}, awaitPromise: true, resultOwnership: 'none'});
        if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
        return ['string', 'number', 'boolean'].includes(r.result.type) ? r.result.value : null;
      },
      viewport: (width, height) => c.send('browsingContext.setViewport', {context, viewport: {width, height}}),
      moveMouse: (x, y) => c.send('input.performActions', {context, actions: [{type: 'pointer', id: 'souris', parameters: {pointerType: 'mouse'},
        actions: [{type: 'pointerMove', x: Math.round(x), y: Math.round(y)}]}]}),
      pressKey(key, {shift = false} = {}) {
        const value = KEYS[key].webdriver;
        const actions = shift
          ? [{type: 'keyDown', value: '\uE008'}, {type: 'keyDown', value}, {type: 'keyUp', value}, {type: 'keyUp', value: '\uE008'}]
          : [{type: 'keyDown', value}, {type: 'keyUp', value}];
        return c.send('input.performActions', {context, actions: [{type: 'key', id: 'clavier', actions}]});
      },
      pressTab() {
        return this.pressKey('Tab');
      },

      async setFiles(selector, file) {
        const r = await c.send('script.evaluate', {expression: `document.querySelector(${JSON.stringify(selector)})`,
          target: {context}, awaitPromise: false, resultOwnership: 'root'});
        await c.send('input.setFiles', {context, element: {sharedId: r.result.sharedId}, files: [file]});
      },
    };
  }
  return {version, newPage, close: async () => { try { await c.send('session.end'); } catch { /* déjà fermé */ } proc.kill(); }};
}


// ─── Aides exécutées dans la page ────────────────────────────────────────────

const PAGE_HELPERS = `const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,t=8000)=>{const s=Date.now();let last;while(Date.now()-s<t){try{const v=await f();if(v)return v;}catch(e){last=e}await sleep(50);}throw new Error('délai dépassé : '+f+(last?' / '+last:''));};`;
/** Exécute `body` (corps d'une fonction asynchrone) dans la page ; les résultats passent en JSON. */
const run = (page, body) => page.eval(`(async()=>{${PAGE_HELPERS}\n${body}})()`);

/** Petit fichier TD Snap (base SQLite) en base64 : deux pages, un dossier, un symbole, une case sans équivalent. */
async function snapFixture() {
  const db = new (await initSqlJs()).Database();
  const link = JSON.stringify({$type: '1', $values: [{$type: '2', LinkedPageId: 'p2', IsVisit: false}]});
  db.exec(`
    CREATE TABLE PageSetProperties (FriendlyName, Language, GridDimension, DefaultHomePageUniqueId);
    INSERT INTO PageSetProperties VALUES ('Essai Snap', 'fr_FR', '2,2', 'p1');
    CREATE TABLE Page (Id, UniqueId, Title, PageType);
    INSERT INTO Page VALUES (1, 'p1', 'Accueil', 1), (2, 'p2', 'Jeux', 1);
    CREATE TABLE PageLayout (Id, PageLayoutSetting, PageId);
    INSERT INTO PageLayout VALUES (1, '2,2,False,0', 1), (2, '2,2,False,0', 2);
    CREATE TABLE ElementReference (Id, ElementType, PageId, BackgroundColor);
    INSERT INTO ElementReference VALUES (1, 0, 1, -5513), (2, 0, 1, NULL), (3, 0, 1, NULL), (4, 0, 2, NULL);
    CREATE TABLE ElementPlacement (Id, GridPosition, GridSpan, Visible, ElementReferenceId, PageLayoutId);
    INSERT INTO ElementPlacement VALUES (1, '0,0', '1,1', 1, 1, 1), (2, '1,0', '1,1', 1, 2, 1), (3, '0,1', '1,1', 1, 3, 1), (4, '0,0', '2,1', 1, 4, 2);
    CREATE TABLE Button (Id, Label, ContentType, LibrarySymbolId, ElementReferenceId);
    INSERT INTO Button VALUES (1, 'soleil', 4, 12, 1), (2, 'jeux', 6, 0, 2), (3, 'singulier/pluriel', 3, 0, 3), (4, 'balle', 4, 0, 4);
    CREATE TABLE CommandSequence (Id, SerializedCommands, ButtonId);
    INSERT INTO CommandSequence VALUES (1, '${link}', 2);`);
  const data = Buffer.from(db.export()).toString('base64');
  db.close();
  return data;
}

/** Petite configuration LifeCompanion (archive ZIP) en base64 : un mot, un dossier, un clavier, une barre de menu, un jeu non repris. */
function lifeCompanionFixture() {
  const act = (...actions) => `<UAM><UAE><Acts etyp="ACTIVATION">${actions.map(a => `<Act ntyp=${a}/>`).join('')}</Acts></UAE></UAM>`;
  const key = (id, row, column, text, content) => `<Cmp ntyp="GPKC" id="${id}" row="${row}" column="${column}" rowSpan="1" columnSpan="1" textContent="${text}">${content}</Cmp>`;
  const list = '<KeyOption ntyp="KeyListNodeKeyOption" selectedLevel="1" specificLevel="false"/>';
  const grid = (id, keys) => `<Cmp ntyp="GridPartGridComponent" id="${id}" userName="${id}"><Grid row="2" column="2">${keys}</Grid></Cmp>`;
  const files = {
    'lifecompanion-configuration.xml': `<Cmp ntyp="LCConfigurationComponent" id="r" firstSelectionPartId="g"><Components>
      <Cmp ntyp="StackComponent" id="s" displayed="g"><StackGrid>${grid('g', key('a', 0, 0, '', list) + key('b', 0, 1, '', list))}
        ${grid('lettres', key('l', 1, 1, 'lettre a', act('"WriteLabelAction"')))}
        ${grid('jeu', key('c', 0, 0, 'Jouer', act('"GameAddCurrentScoreAction"')))}</StackGrid></Cmp>
      <Cmp ntyp="StackComponent" id="m" displayed="n"><StackGrid>${grid('n', key('d', 0, 0, 'picto', act('"MoveToGridAction" targetGridId="g"'))
        + key('f', 0, 1, 'Clavier', act('"MoveToGridAction" targetGridId="lettres"')) + key('e', 1, 0, 'Jeu', act('"MoveToGridAction" targetGridId="jeu"')))}</StackGrid></Cmp></Components></Cmp>`,
    'lifecompanion-configuration-description.xml': '<ConfigurationDescription configurationName="Essai LC"/>',
    'keylist/lifecompanion-keylist.xml': `<KeyListNode ntyp="KLN" id="t" text="Mots"><KeyListNode ntyp="KLL" id="x" text="étoile" imageId2="i1"/>
      <KeyListNode ntyp="KLN" id="y" text="maison" enableWrite="false" enableSpeak="false"><KeyListNode ntyp="KLL" id="z" text="porte"/></KeyListNode></KeyListNode>`,
    'keylist/images/i1.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><circle cx="10" cy="10" r="8"/></svg>',
  };
  const parts = [], directory = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text), data = zlib.deflateRawSync(raw), file = Buffer.from(name);
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(file.length, 26);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(raw.length, 24); central.writeUInt16LE(file.length, 28); central.writeUInt32LE(offset, 42);
    parts.push(local, file, data); directory.push(central, file);
    offset += 30 + file.length + data.length;
  }
  const end = Buffer.alloc(22), index = Buffer.concat(directory);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(index.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, index, end]).toString('base64');
}

/** Routes vérifiées (l'adresse inconnue doit mener à la page « introuvable »). */
const ROUTES = ['', 'edition', 'grilles', 'impression', 'profils', 'reglages', 'donnees', 'aide', 'a-propos', 'adresse-inconnue'];

// ─── Scénarios ───────────────────────────────────────────────────────────────

async function scenarios(browser, base, missing, check, server) {
  const a = await browser.newPage();
  await a.viewport(1280, 900);
  await a.navigate(base + '#/');
  check('chargement initial (titre h1 affiché, langue du document : fr)',
    JSON.parse(await run(a, `const h1=await until(()=>document.querySelector('main h1'));
      return JSON.stringify(!!h1.textContent.trim() && document.documentElement.lang==='fr');`)));

  for (const [width, height] of [[1280, 900], [320, 640]]) {
    await a.viewport(width, height);
    const problems = [];
    for (const route of ROUTES) {
      const res = JSON.parse(await run(a, `location.hash='#/${route}';await sleep(150);
        const h1=await until(()=>document.querySelector('main h1'));await sleep(100);
        return JSON.stringify({h1:h1.textContent.trim(),overflow:document.documentElement.scrollWidth-innerWidth,title:document.title});`));
      if (!res.h1 || res.overflow > 0 || !res.title.endsWith('AugCom')) problems.push(`/${route} : ${JSON.stringify(res)}`);
    }
    check(`${ROUTES.length} pages à ${width}px : titre présent, aucun débordement horizontal`, problems.length === 0, problems.join(' ; '));
  }
  await a.viewport(1280, 900);

  const notFound = JSON.parse(await run(a, `location.hash='#/adresse-inconnue';
    await until(()=>document.querySelector('main a[href]'));const link=document.querySelector('main a[href]');
    link.click();await until(()=>location.hash==='#/');
    return JSON.stringify({hash:location.hash,title:document.title});`));
  check('page introuvable : le lien ramène à l\'écran de communication', notFound.title === 'Grille en cours — AugCom', JSON.stringify(notFound));

  const language = JSON.parse(await run(a, `const buttons=[...document.querySelectorAll('header [role=group] button')];
    buttons[1].click();await sleep(200);
    const en={lang:document.documentElement.lang,title:document.title,pressed:buttons[1].getAttribute('aria-pressed')};
    await sleep(800);return JSON.stringify({en});`));
  // La langue choisie est enregistrée dans le profil : retrouvée après rechargement, dès le premier affichage.
  await a.reload();
  const reloaded = JSON.parse(await run(a, `const first=document.documentElement.lang;
    await until(()=>document.querySelector('main h1'));await sleep(300);
    const after={first,lang:document.documentElement.lang,title:document.title};
    document.querySelectorAll('header [role=group] button')[0].click();await sleep(800);
    return JSON.stringify({...after,back:document.documentElement.lang});`));
  check('changement de langue : anglais (lang, titre, bouton enfoncé), conservé au rechargement, puis retour au français',
    language.en.lang === 'en' && language.en.title === 'Current board — AugCom' && language.en.pressed === 'true'
    && reloaded.first === 'en' && reloaded.lang === 'en' && reloaded.title === 'Current board — AugCom' && reloaded.back === 'fr',
    JSON.stringify({language, reloaded}));

  // Clavier : le premier Tab atteint le lien d'évitement, visible ; il mène au contenu principal.
  await a.reload();
  await run(a, `await until(()=>document.querySelector('main h1'));return 1;`);
  await a.pressTab();
  const skip = JSON.parse(await run(a, `await sleep(300);const el=document.activeElement;
    const rect=el.getBoundingClientRect();
    const visible=el.classList.contains('skip-link')&&rect.top>=0&&el.matches(':focus-visible');
    el.click();await sleep(100);
    return JSON.stringify({visible,focus:document.activeElement?.id});`));
  check('clavier : lien d\'évitement visible au premier Tab, focus sur le contenu principal', skip.visible && skip.focus === 'main-content',
    JSON.stringify(skip));

  // Données : premier lancement (profil et grille d'exemple dans IndexedDB), export d'une grille,
  // réimport (ajout), puis persistance après rechargement de la page.
  const data = JSON.parse(await run(a, `location.hash='#/donnees';
    const counts=()=>document.querySelector('[data-testid=counts]')?.textContent??'';
    await until(()=>counts().includes(': 1'));
    const profile=document.querySelector('[data-testid=profile]').textContent.trim();
    let captured=null;
    const create=URL.createObjectURL;
    URL.createObjectURL=blob=>{captured=blob;return create.call(URL,blob);};
    const click=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=function(){if(!this.download)click.call(this);};
    document.querySelector('[data-testid=export-board]').click();
    await until(()=>captured);
    URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;
    const text=await captured.text();
    const input=document.querySelector('[data-testid=import-file]');
    const transfer=new DataTransfer();
    transfer.items.add(new File([text],'grille.augcom',{type:'application/json'}));
    input.files=transfer.files;input.dispatchEvent(new Event('change'));
    await until(()=>document.querySelector('[data-testid=import-confirm]'));
    document.querySelector('[data-testid=import-confirm]').click();
    await until(()=>counts().includes(': 2'));
    return JSON.stringify({profile,format:JSON.parse(text).format,after:counts().trim()});`));
  await a.reload();
  const persisted = JSON.parse(await run(a, `await until(()=>document.querySelector('[data-testid=counts]')?.textContent.includes(': 2'));
    return JSON.stringify(document.querySelector('[data-testid=counts]').textContent.trim());`));
  check('données : profil créé au premier lancement, export puis réimport d\'une grille, conservés après rechargement',
    data.profile === 'Profil ouvert : Mon profil' && data.format === 'augcom' && persisted.startsWith('Grilles de ce profil : 2'),
    JSON.stringify({data, persisted}));

  // Communication (tablette paysage) : la grille tient dans l'écran, cases d'au moins 44 px ;
  // toucher des cases compose la phrase ; un dossier s'ouvre, le retour ramène à l'accueil.
  await a.viewport(1024, 768);
  const comm = JSON.parse(await run(a, `location.hash='#/';
    await until(()=>document.querySelectorAll('app-tile button').length===6);
    const tiles=()=>[...document.querySelectorAll('app-tile button')];
    const sizes=tiles().map(t=>t.getBoundingClientRect()).map(r=>Math.min(r.width,r.height));
    const fits=document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth;
    const words=()=>[...document.querySelectorAll('app-sentence-bar li button')].map(b=>b.textContent.trim());
    tiles()[0].click();await until(()=>words().length===1);
    tiles()[2].click();await until(()=>words().length===2);
    const sentence=words();
    tiles().find(t=>t.textContent.includes('fruits')).click();
    await until(()=>document.querySelector('.board-nav__title').textContent.trim()==='Fruits');
    const fruitTiles=tiles().length;
    document.querySelector('[data-testid=nav-back]').click();
    await until(()=>document.querySelector('.board-nav__title').textContent.trim()==='Accueil');
    document.querySelector('[data-testid=backspace]').click();await until(()=>words().length===2);
    document.querySelector('[data-testid=clear]').click();await until(()=>words().length===0);
    return JSON.stringify({fits,minSize:Math.min(...sizes),sentence,fruitTiles});`));
  check('communication à 1024 × 768 : grille sans défilement, cases ≥ 44 px, phrase composée, dossier ouvert puis refermé, phrase effacée',
    comm.fits && comm.minSize >= 44 && comm.sentence.join(' ') === 'moi vous' && comm.fruitTiles === 2, JSON.stringify(comm));

  // Thèmes : contrastes calculés sur le CSS construit (WCAG 2.2 AA ; 7:1 pour le texte en contraste renforcé).
  const contrast = JSON.parse(await run(a, `const lum=c=>{const m=c.match(/\\d+(\\.\\d+)?/g).slice(0,3).map(Number).map(v=>v/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4);return 0.2126*m[0]+0.7152*m[1]+0.0722*m[2];};
    const probe=document.createElement('span');document.body.append(probe);
    const color=name=>{probe.style.color='var('+name+')';return getComputedStyle(probe).color;};
    const ratio=(x,y)=>{const [p,q]=[lum(color(x)),lum(color(y))].sort((m,n)=>n-m);return (p+0.05)/(q+0.05);};
    const pairs=[['--ac-color-text','--ac-color-bg',4.5],['--ac-color-text','--ac-color-surface',4.5],['--ac-color-text','--ac-color-surface-alt',4.5],
      ['--ac-color-text-muted','--ac-color-surface',4.5],['--ac-color-on-accent','--ac-color-accent',4.5],['--ac-color-on-accent','--ac-color-accent-hover',4.5],['--ac-color-accent','--ac-color-surface',4.5],
      ['--ac-color-on-danger','--ac-color-danger',4.5],['--ac-color-text','--ac-color-danger-subtle',4.5],['--ac-color-text','--ac-color-success-subtle',4.5],
      ['--ac-color-tile-text','--ac-color-tile-bg',4.5],['--ac-color-border-strong','--ac-color-surface',3],['--ac-color-focus','--ac-color-surface',3],
      ['--ac-color-focus','--ac-color-bg',3],['--ac-color-tile-border','--ac-color-board-bg',3]];
    const failures=[];
    const root=document.documentElement;const initial=root.getAttribute('data-theme');
    for(const theme of ['light','dark'])for(const high of [false,true]){
      root.setAttribute('data-theme',theme);root.toggleAttribute('data-high-contrast',high);
      for(const [x,y,min] of pairs){const need=high&&min===4.5?7:min;const r=ratio(x,y);if(r<need)failures.push(theme+(high?' contrasté ':' ')+x+'/'+y+' '+r.toFixed(2));}
    }
    root.setAttribute('data-theme',initial);root.removeAttribute('data-high-contrast');
    probe.remove();
    return JSON.stringify(failures);`));
  check('contrastes des thèmes clair et sombre, normaux et renforcés (texte ≥ 4,5:1 ou 7:1, bordures et focus ≥ 3:1)', contrast.length === 0, contrast.join(' ; '));

  // Bouton enfoncé sous la souris : le texte (couleur « sur accent ») doit garder un fond d'accent.
  const pressed = `document.querySelector('.app-header__languages [aria-pressed=true]')`;
  const spot = JSON.parse(await run(a, `const r=${pressed}.getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2});`));
  await a.moveMouse(spot.x, spot.y);
  const hover = JSON.parse(await run(a, `await sleep(400);const b=${pressed};const probe=document.createElement('span');probe.style.color='var(--ac-color-accent-hover)';
    document.body.append(probe);const expected=getComputedStyle(probe).color;probe.remove();
    return JSON.stringify({hovered:b.matches(':hover'),background:getComputedStyle(b).backgroundColor,expected});`));
  await a.moveMouse(1, 1);
  check('bouton enfoncé survolé à la souris : fond d\'accent conservé, texte lisible', hover.hovered && hover.background === hover.expected, JSON.stringify(hover));

  // Thème : blanc par défaut, noir par le bouton de l'en-tête, retrouvé dès le premier affichage après rechargement.
  const themeState = `[document.documentElement.getAttribute('data-theme'),getComputedStyle(document.body).backgroundColor,document.documentElement.hasAttribute('data-high-contrast')].join(' ')`;
  const theme = JSON.parse(await run(a, `location.hash='#/reglages';
    await until(()=>document.querySelector('[data-testid=high-contrast]'));await sleep(400);const light=${themeState};
    document.querySelector('[data-testid=theme-toggle]').click();await sleep(400);const dark=${themeState};
    const checked=document.querySelector('[data-testid=theme] input[value=dark]').checked;
    document.querySelector('[data-testid=high-contrast]').click();await sleep(900);
    return JSON.stringify({light,dark,checked,high:${themeState}});`));
  await a.reload();
  const themeAfter = JSON.parse(await run(a, `const first=${themeState};await until(()=>document.querySelector('[data-testid=high-contrast]'));
    document.querySelector('[data-testid=high-contrast]').click();document.querySelector('[data-testid=theme-toggle]').click();await sleep(900);
    return JSON.stringify({first,back:${themeState}});`));
  check('thème : blanc par défaut, noir par le bouton de l\'en-tête, contraste renforcé, conservés au rechargement',
    theme.light === 'light rgb(255, 255, 255) false' && theme.dark === 'dark rgb(15, 17, 21) false' && theme.checked && theme.high === 'dark rgb(0, 0, 0) true'
    && themeAfter.first === theme.high && themeAfter.back === theme.light, JSON.stringify({theme, themeAfter}));

  // Clavier dans la grille, avec de vraies touches : flèches, puis Entrée ouvre le dossier,
  // le focus passe à la première case de la nouvelle page.
  await a.viewport(1024, 768);
  await run(a, `location.hash='#/';await until(()=>document.querySelectorAll('app-tile button').length===6);
    document.querySelector('[data-testid=clear]').click();await sleep(100);
    document.querySelector('app-tile button').focus();return 1;`);
  await a.pressKey('ArrowRight');
  const keyRight = JSON.parse(await run(a, `await sleep(100);return JSON.stringify(document.activeElement?.textContent.trim());`));
  await a.pressKey('Enter');
  const keyboard = JSON.parse(await run(a, `await until(()=>document.querySelector('.board-nav__title')?.textContent.trim()==='Fruits');await sleep(300);
    return JSON.stringify({focus:document.activeElement?.textContent.trim(),visible:document.activeElement?.matches(':focus-visible'),
      words:[...document.querySelectorAll('app-sentence-bar li button')].map(b=>b.textContent.trim()),
      tabStops:[...document.querySelectorAll('app-tile button')].filter(b=>b.tabIndex===0).length});`));
  await run(a, `document.querySelector('[data-testid=nav-home]').click();document.querySelector('[data-testid=clear]').click();await sleep(100);return 1;`);
  check('clavier dans la grille : flèche droite, Entrée ouvre le dossier, focus visible sur sa première case, un seul arrêt de tabulation',
    keyRight.startsWith('fruits') && keyboard.focus.startsWith('banane') && keyboard.visible && keyboard.words.length === 0
    && keyboard.tabStops === 1, JSON.stringify({keyRight, keyboard}));

  // Édition : ajout d'une case avec un pictogramme, déplacement au clavier (vraies touches), conservation
  // après rechargement, case utilisable en communication, puis suppression (grille d'origine retrouvée).
  const added = JSON.parse(await run(a, `location.hash='#/';const link=await until(()=>document.querySelector('[data-testid=edit-board]'));
    link.click();await until(()=>document.querySelectorAll('app-edit-tile').length===6);
    const fits=document.documentElement.scrollHeight<=innerHeight;
    document.querySelector('[data-area-id=free-3-0]').click();
    const dialog=await until(()=>document.querySelector('app-tile-editor dialog[open]'));await sleep(100);
    const focus=document.activeElement.id;
    const input=document.querySelector('#tile-text');input.value='soleil';input.dispatchEvent(new Event('input'));await sleep(100);
    document.querySelector('[data-testid=picker-search]').click();
    (await until(()=>document.querySelector('[data-testid=picker-results] button'))).click();
    const img=await until(()=>document.querySelector('[data-testid=tile-image]'));await until(()=>img.complete&&img.naturalWidth>0);
    const small=[...dialog.querySelectorAll('button,select,input')].map(c=>c.matches('[type=checkbox],[type=file]')?c.closest('label'):c)
      .filter(c=>c.getBoundingClientRect().height<43.5).map(c=>c.id||c.textContent.trim());
    document.querySelector('[data-testid=tile-save]').click();
    await until(()=>document.querySelectorAll('app-edit-tile').length===7);
    document.querySelector('[data-testid=edit-move]').click();await sleep(200);
    return JSON.stringify({fits,focus,small,moving:document.activeElement.textContent.trim()});`));
  await a.pressKey('ArrowRight');
  await a.pressKey('Enter');
  await run(a, `await until(()=>document.querySelector('[data-area-id=free-3-0]'));await sleep(900);return 1;`);
  await a.reload();
  const edited = JSON.parse(await run(a, `await until(()=>document.querySelectorAll('app-edit-tile').length===7);
    const kept=!!document.querySelector('[data-area-id=free-3-0]')&&!document.querySelector('[data-area-id=free-4-0]');
    document.querySelector('[data-testid=edit-done]').click();
    await until(()=>document.querySelectorAll('app-tile button').length===7);
    const tile=[...document.querySelectorAll('app-tile button')].find(t=>t.textContent.includes('soleil'));
    tile.click();await until(()=>document.querySelectorAll('app-sentence-bar li').length===1);
    document.querySelector('[data-testid=clear]').click();
    document.querySelector('[data-testid=edit-board]').click();
    await until(()=>document.querySelectorAll('app-edit-tile').length===7);
    [...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('soleil')).click();await sleep(100);
    document.querySelector('[data-testid=edit-delete]').click();
    await until(()=>document.querySelectorAll('app-edit-tile').length===6);await sleep(900);
    return JSON.stringify({kept});`));
  check('édition : case ajoutée avec un pictogramme, déplacée au clavier, conservée au rechargement, utilisable, supprimée',
    added.fits && added.focus === 'tile-text' && added.small.length === 0 && added.moving === 'soleil' && edited.kept,
    JSON.stringify({added, edited}));

  // Pages : une case crée la page qu'elle ouvre, la page est réglée, ouverte en communication, puis supprimée.
  // Le crayon masqué dans les réglages disparaît de l'écran de communication.
  const pagesMade = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    const type=(s,v)=>{const i=q(s);i.value=v;i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input'));};
    const small=dialog=>[...dialog.querySelectorAll('button,select,input')].map(c=>c.matches('[type=checkbox],[type=file]')?c.closest('label'):c)
      .filter(c=>c.getBoundingClientRect().height<43.5).map(c=>c.id||c.textContent.trim());
    q('[data-area-id=free-3-0]').click();await until(()=>q('app-tile-editor dialog[open]'));
    type('#tile-text','jeux');type('#tile-folder','new');await sleep(100);q('[data-testid=tile-save]').click();
    await until(()=>[...q('#edit-page').options].some(o=>o.text==='jeux'));
    type('#edit-page',[...q('#edit-page').options].find(o=>o.text==='jeux').value);
    await until(()=>q('main h1').textContent.includes('jeux'));
    q('[data-testid=page-settings]').click();const dialog=await until(()=>q('app-page-editor dialog[open]'));
    const tooSmall=small(dialog);
    type('#page-name','Mes jeux');type('#page-columns','4');await sleep(100);q('[data-testid=page-save]').click();
    await until(()=>q('main h1').textContent.includes('Mes jeux')&&document.querySelectorAll('.empty').length===8);
    const fits=document.documentElement.scrollHeight<=innerHeight;
    q('[data-testid=edit-done]').click();await until(()=>document.querySelectorAll('app-tile button').length===7);
    [...document.querySelectorAll('app-tile button')].find(t=>t.textContent.includes('jeux')).click();
    await until(()=>q('.board-nav__title').textContent.trim()==='Mes jeux');
    q('[data-testid=clear]').click();q('[data-testid=edit-board]').click();
    await until(()=>q('main h1').textContent.includes('Modifier la page Mes jeux'));
    q('[data-testid=page-settings]').click();await until(()=>q('[data-testid=page-delete]'));q('[data-testid=page-delete]').click();
    await until(()=>document.querySelectorAll('app-edit-tile').length===7);
    [...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('jeux')).click();await sleep(100);
    q('[data-testid=edit-delete]').click();await until(()=>document.querySelectorAll('app-edit-tile').length===6);
    const pages=q('#edit-page').options.length;
    location.hash='#/reglages';(await until(()=>q('[data-testid=edit-button]'))).click();
    location.hash='#/';await until(()=>document.querySelectorAll('app-tile button').length===6);
    const hidden=!q('[data-testid=edit-board]');
    location.hash='#/reglages';(await until(()=>q('[data-testid=edit-button]'))).click();await sleep(900);
    return JSON.stringify({tooSmall,fits,pages,hidden});`));
  check('pages : créée depuis une case, réglée, ouverte en communication, supprimée ; crayon masqué par le réglage',
    pagesMade.tooSmall.length === 0 && pagesMade.fits && pagesMade.pages === 6 && pagesMade.hidden, JSON.stringify(pagesMade));

  // Image personnelle : photo réduite, affichée en communication après rechargement, puis supprimée des données.
  const photo = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    location.hash='#/edition';(await until(()=>q('[data-area-id=free-3-0]'))).click();await until(()=>q('app-tile-editor dialog[open]'));
    const text=q('#tile-text');text.value='papa';text.dispatchEvent(new Event('input'));
    const canvas=document.createElement('canvas');canvas.width=2000;canvas.height=1500;
    const c=canvas.getContext('2d');c.fillStyle='#3366cc';c.fillRect(0,0,2000,1500);
    const blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg'));
    const transfer=new DataTransfer();transfer.items.add(new File([blob],'photo.jpg',{type:'image/jpeg'}));
    const input=q('#image-file');const height=input.closest('label').getBoundingClientRect().height;
    input.files=transfer.files;input.dispatchEvent(new Event('change'));
    await until(()=>q('[data-testid=tile-image]'));q('[data-testid=tile-save]').click();
    await until(()=>document.querySelectorAll('app-edit-tile').length===7);
    q('[data-testid=edit-done]').click();await until(()=>q('app-tile'));await sleep(900);
    return JSON.stringify({height});`));
  await a.reload();
  const photoKept = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    const tile=await until(()=>[...document.querySelectorAll('app-tile button')].find(t=>t.textContent.includes('papa')));
    const img=await until(()=>tile.querySelector('img'));await until(()=>img.complete&&img.naturalWidth>0);
    const size=img.naturalWidth+'x'+img.naturalHeight;
    q('[data-testid=edit-board]').click();await until(()=>document.querySelectorAll('app-edit-tile').length===7);
    [...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('papa')).click();await sleep(100);
    q('[data-testid=edit-delete]').click();await until(()=>document.querySelectorAll('app-edit-tile').length===6);
    location.hash='#/donnees';(await until(()=>q('[data-testid=images-delete]'))).click();
    (await until(()=>q('[data-testid=images-confirm]'))).click();
    await until(()=>q('[data-testid=image-counts]')?.textContent.includes(': 0,'));
    return JSON.stringify({size});`));
  check('image personnelle : photo réduite à 800 px, affichée en communication après rechargement, supprimée une fois inutilisée',
    photo.height >= 43.5 && photoKept.size === '800x600', JSON.stringify({photo, photoKept}));

  // Autres formes et actions : forme ajoutée dans l'éditeur, proposée à l'appui long au clavier en communication.
  const forms = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    const type=(s,v)=>{const i=q(s);i.value=v;i.dispatchEvent(new Event(i.tagName==='SELECT'?'change':'input'));};
    location.hash='#/edition';const tile=await until(()=>[...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('moi')));
    tile.click();await sleep(100);q('[data-testid=edit-modify]').click();const dialog=await until(()=>q('app-tile-editor dialog[open]'));
    q('[data-testid=form-add]').click();await sleep(100);type('#tile-text','je');
    for(const d of dialog.querySelectorAll('details'))d.open=true;await sleep(100);
    type('#grammar-person','first');
    const small=[...dialog.querySelectorAll('button,select,input,summary')].map(c=>c.matches('[type=checkbox],[type=file]')?c.closest('label'):c)
      .filter(c=>c.getBoundingClientRect().height<43.5).map(c=>c.id||c.textContent.trim());
    const overflow=dialog.scrollWidth-dialog.clientWidth;
    q('[data-testid=tile-save]').click();await until(()=>!q('app-tile-editor'));
    q('[data-testid=edit-done]').click();
    (await until(()=>[...document.querySelectorAll('app-tile button')].find(t=>t.textContent.includes('moi')))).focus();
    return JSON.stringify({small,overflow});`));
  await a.pressKey('Enter', {shift: true});
  const formChosen = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    const choice=await until(()=>[...document.querySelectorAll('.forms-dialog[open] button')].find(b=>b.textContent.trim()==='je'));
    choice.click();const word=await until(()=>q('app-sentence-bar li button'));const text=word.textContent.trim();
    q('[data-testid=clear]').click();
    q('[data-testid=edit-board]').click();
    (await until(()=>[...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('moi')))).click();await sleep(100);
    q('[data-testid=edit-modify]').click();await until(()=>q('app-tile-editor dialog[open]'));
    document.querySelectorAll('[data-testid=tile-forms] button[aria-pressed]')[1].click();await sleep(100);
    q('[data-testid=form-remove]').click();await sleep(100);q('[data-testid=tile-save]').click();
    await until(()=>!q('app-tile-editor'));await sleep(900);
    return JSON.stringify({text});`));
  check('autres formes et actions : forme ajoutée dans l\'éditeur, choisie avec Maj + Entrée en communication, puis supprimée',
    forms.small.length === 0 && forms.overflow <= 0 && formChosen.text === 'je', JSON.stringify({forms, formChosen}));

  // Palettes : créée dans les réglages, utilisée au clavier (vraies flèches) pour une case, puis supprimée.
  const palette = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    const type=(i,v,e='input')=>{i.value=v;i.dispatchEvent(new Event(e));};
    location.hash='#/reglages';(await until(()=>q('[data-testid=palettes-details] summary'))).click();q('[data-testid=palette-new]').click();
    const name=await until(()=>q('#palette-name'));type(name,'Essai');type(q('app-palettes input[type=color]'),'#ffe119');await sleep(100);
    q('[data-testid=palette-add-color]').click();await sleep(100);type(document.querySelectorAll('app-palettes input[type=color]')[1],'#bfef45');await sleep(100);
    const small=[...document.querySelectorAll('app-palettes button,app-palettes input')].filter(c=>c.getBoundingClientRect().height<43.5).length;
    q('[data-testid=palette-save]').click();await until(()=>document.querySelectorAll('[data-testid=palette]').length===8);
    location.hash='#/edition';(await until(()=>[...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('moi')))).click();await sleep(100);
    q('[data-testid=edit-modify]').click();const dialog=await until(()=>q('app-tile-editor dialog[open]'));
    q('[data-testid=look-details] summary').click();await sleep(100);q('[data-testid=color-background] input[type=checkbox]').click();await sleep(100);
    type(q('[data-testid=color-background] select'),'7','change');await sleep(100);
    const colors=[...document.querySelectorAll('[data-testid=color-background] input[type=radio]')];
    const smallSwatches=colors.filter(c=>c.getBoundingClientRect().height<41.5).length;
    colors[0].click();colors[0].focus();
    return JSON.stringify({small,smallSwatches,count:colors.length,overflow:dialog.scrollWidth-dialog.clientWidth});`));
  await a.pressKey('ArrowRight');
  const colored = JSON.parse(await run(a, `const q=s=>document.querySelector(s);await sleep(100);q('[data-testid=tile-save]').click();await until(()=>!q('app-tile-editor'));
    q('[data-testid=edit-done]').click();
    const tile=await until(()=>[...document.querySelectorAll('app-tile button')].find(t=>t.textContent.includes('moi')));const background=getComputedStyle(tile).backgroundColor;
    q('[data-testid=edit-board]').click();(await until(()=>[...document.querySelectorAll('app-edit-tile button')].find(t=>t.textContent.includes('moi')))).click();await sleep(100);
    q('[data-testid=edit-modify]').click();await until(()=>q('app-tile-editor dialog[open]'));
    q('[data-testid=look-details] summary').click();await sleep(100);q('[data-testid=color-background] input[type=checkbox]').click();await sleep(100);q('[data-testid=tile-save]').click();await until(()=>!q('app-tile-editor'));
    location.hash='#/reglages';(await until(()=>document.querySelectorAll('[data-testid=palette-delete]')[7])).click();
    (await until(()=>q('[data-testid=palette-delete-confirm]'))).click();await until(()=>document.querySelectorAll('[data-testid=palette]').length===7);await sleep(900);
    return JSON.stringify({background});`));
  check('palettes : créée dans les réglages, couleur choisie aux flèches pour une case, vue en communication, palette supprimée',
    palette.small === 0 && palette.smallSwatches === 0 && palette.count === 2 && palette.overflow <= 0 && colored.background === 'rgb(191, 239, 69)',
    JSON.stringify({palette, colored}));

  // Plusieurs cases : choix au clavier (vraies touches), couleur commune, annulation en une fois.
  await run(a, `const q=s=>document.querySelector(s);location.hash='#/edition';await until(()=>document.querySelectorAll('app-edit-tile').length===6);
    q('[data-testid=edit-multiple]').click();await sleep(100);q('app-edit-tile button').focus();return 1;`);
  await a.pressKey('Enter');
  await a.pressKey('ArrowRight');
  await a.pressKey('Enter');
  const many = JSON.parse(await run(a, `const q=s=>document.querySelector(s);await sleep(100);
    const chosen=document.querySelectorAll('app-edit-tile [aria-pressed=true]').length;q('[data-testid=edit-modify]').click();
    const dialog=await until(()=>q('app-tiles-editor dialog[open]'));const focus=document.activeElement.id;
    q('[data-testid=tiles-color-background] [data-testid=change-color]').click();await sleep(100);
    for(const d of dialog.querySelectorAll('details'))d.open=true;
    const palette=q('[data-testid=tiles-color-background] select');palette.value='2';palette.dispatchEvent(new Event('change'));await sleep(100);
    q('[data-testid=tiles-color-background] input[type=radio][value="#ffe119"]').click();await sleep(100);
    const small=[...dialog.querySelectorAll('button,select,input,summary')].map(c=>c.matches('[type=checkbox]')?c.closest('label'):c)
      .filter(c=>c.getBoundingClientRect().height<(c.type==='radio'?41.5:43.5)).length;
    const overflow=dialog.scrollWidth-dialog.clientWidth;
    q('[data-testid=tiles-save]').click();await until(()=>!q('app-tiles-editor'));
    const yellow=()=>[...document.querySelectorAll('app-edit-tile button')].filter(b=>getComputedStyle(b).backgroundColor==='rgb(255, 225, 25)').length;
    const colored=yellow();q('[data-testid=edit-undo]').click();await sleep(900);
    return JSON.stringify({chosen,focus,small,overflow,colored,undone:yellow()});`));
  check('plusieurs cases : choisies au clavier, couleur commune, annulée en une fois',
    many.chosen === 2 && many.focus === 'tiles-editor-title' && many.small === 0 && many.overflow <= 0 && many.colored === 2 && many.undone === 0,
    JSON.stringify(many));

  // Formes tirées de DBnary : réponse simulée (aucune requête réelle), choix du sens, cibles, puis abandon de la fenêtre.
  const dictionary = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const real=window.fetch;let asked=0;
    const L='http://www.lexinfo.net/ontology/2.0/lexinfo#',O='http://www.w3.org/ns/lemon/ontolex#',v=value=>({value});
    const row=(text,number)=>({entry:v('e'),part:v(L+'noun'),kind:v(O+'otherForm'),text:v(text),number:v(L+number),gender:v(L+'masculine')});
    window.fetch=(url,options)=>String(url).startsWith('https://kaiko.getalp.org/')
      ?(asked++,Promise.resolve(new Response(JSON.stringify({results:{bindings:[row('non','singular'),row('nons','plural')]}})))):real(url,options);
    try{
      location.hash='#/edition';await until(()=>document.querySelectorAll('app-edit-tile').length===6);
      [...document.querySelectorAll('app-edit-tile button')].find(b=>b.textContent.includes('non')).click();await sleep(60);
      q('[data-testid=edit-modify]').click();await until(()=>q('app-tile-editor dialog[open]'));const before=asked;
      q('[data-testid=lookup]').click();const choice=await until(()=>q('[data-testid=lookup-results] button'));
      const label=choice.textContent.trim(),height=Math.min(choice.getBoundingClientRect().height,q('[data-testid=lookup]').getBoundingClientRect().height);
      choice.click();await until(()=>q('[data-testid=tile-forms]').textContent.includes('nons'));
      q('[data-testid=tile-cancel]').click();await until(()=>!q('app-tile-editor'));
      return JSON.stringify({before,asked,label,height});
    }finally{window.fetch=real;}`));
  check('formes tirées de DBnary : demandées par un bouton seulement, sens choisi, formes ajoutées à la case',
    dictionary.before === 0 && dictionary.asked === 1 && dictionary.label === 'Nom (masculin) : non, nons' && dictionary.height >= 43.5, JSON.stringify(dictionary));

  // Conjugaison dans l'éditeur, sans réseau : formes montrées puis ajoutées ; fenêtre abandonnée.
  const conjugated = JSON.parse(await run(a, `const q=s=>document.querySelector(s);
    location.hash='#/edition';(await until(()=>q('[data-area-id=free-3-0]'))).click();await until(()=>q('app-tile-editor dialog[open]'));
    const text=q('#tile-text');text.value='venir';text.dispatchEvent(new Event('input'));(await until(()=>q('[data-testid=conjugate]'))).click();
    const shown=(await until(()=>q('[data-testid=conjugation]'))).textContent;const add=q('[data-testid=conjugation-add]');
    const height=Math.min(add.getBoundingClientRect().height,q('[data-testid=conjugate]').getBoundingClientRect().height);add.click();
    await until(()=>q('[data-testid=tile-forms]').textContent.includes('viendront'));
    const dialog=q('app-tile-editor dialog'),fits=dialog.scrollWidth<=dialog.clientWidth;
    q('[data-testid=tile-cancel]').click();await until(()=>!q('app-tile-editor'));
    return JSON.stringify({shown:shown.includes('viens, viens, vient, venons, venez, viennent'),height,fits});`));
  check('conjugaison : formes montrées puis ajoutées à la case, sans débordement',
    conjugated.shown && conjugated.fits && conjugated.height >= 43.5, JSON.stringify(conjugated));

  // Accord et conjugaison sur la page « Phrases » : pronom, verbe, infinitif, article, adjectif, temps ; tout tient à l'écran.
  const agreement = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const shown=()=>[...document.querySelectorAll('app-tile .tile__text')].map(t=>t.textContent);
    const tap=async word=>{[...document.querySelectorAll('app-tile button')].find(b=>b.querySelector('.tile__text').textContent===word).click();await sleep(60);};
    const sentence=()=>[...document.querySelectorAll('app-sentence-bar li button')].map(b=>b.textContent.trim()).join(' ');
    location.hash='#/';await until(()=>document.querySelectorAll('app-tile button').length===6);await tap('phrases');
    await until(()=>shown().includes('manger'));q('[data-testid=clear]').click();await sleep(60);
    for(const word of ['elle','veut','manger','les'])await tap(word);await tap('pommes');const first=sentence();
    q('[data-testid=clear]').click();await sleep(60);q('[data-tense=past]').click();await sleep(60);
    for(const word of ['je','étais'])await tap(word);const elided=sentence();q('[data-testid=clear]').click();await sleep(60);
    for(const word of ['nous','mangions'])await tap(word);const second=sentence();
    q('[data-testid=backspace]').click();await sleep(60);const corrected=shown().includes('mangions');
    const fits=document.documentElement.scrollHeight<=innerHeight;
    const small=[...document.querySelectorAll('app-tile button,[data-tense]')].filter(b=>b.getBoundingClientRect().height<43.5).length;
    q('[data-tense=present]').click();q('[data-testid=clear]').click();q('[data-testid=nav-home]').click();await sleep(100);
    return JSON.stringify({first,elided,second,corrected,fits,small});`));
  check('accord et conjugaison : « elle veut manger les pommes », passé, élision, correction en effaçant un mot, sans défilement',
    agreement.first === 'elle veut manger les pommes' && agreement.elided === 'j\' étais' && agreement.second === 'nous mangions' && agreement.corrected && agreement.fits && agreement.small === 0,
    JSON.stringify(agreement));

  // Impression : une feuille par page aux proportions du papier, rien ne dépasse ; fenêtre d'impression ouverte une fois.
  const printed = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const all=s=>[...document.querySelectorAll(s)];
    const real=window.print;let calls=0;window.print=()=>calls++;
    try{
      location.hash='#/impression';await until(()=>all('.sheet').length===6);await sleep(300);
      const ratio=()=>{const r=q('.sheet').getBoundingClientRect();return r.width/r.height;};
      const spills=()=>all('.sheet__content,.sheet .tile').filter(e=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).length;
      const landscape=ratio(),landscapeSpills=spills();
      q('input[value=portrait]').click();await sleep(200);const portrait=ratio(),portraitSpills=spills();
      q('[data-testid=print]').click();await until(()=>calls);await sleep(100);
      return JSON.stringify({landscape,portrait,landscapeSpills,portraitSpills,calls});
    }finally{window.print=real;}`));
  check('impression : une feuille A4 par page, paysage et portrait, rien ne dépasse, fenêtre d\'impression ouverte',
    Math.abs(printed.landscape - 297 / 210) < 0.02 && Math.abs(printed.portrait - 210 / 297) < 0.02
    && printed.landscapeSpills === 0 && printed.portraitSpills === 0 && printed.calls === 1, JSON.stringify(printed));

  // Grilles : création d'une grille vide, retour à la grille d'exemple, rechargement, suppression.
  const boards = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const cards=()=>[...document.querySelectorAll('[data-testid=board-card]')];
    location.hash='#/grilles';await until(()=>cards().length===2);const opened=cards().findIndex(c=>c.querySelector('[data-testid=board-open]'));
    const name=q('[data-testid=new-name]');name.value='École';name.dispatchEvent(new Event('input'));await sleep(100);
    q('[data-testid=board-create]').click();
    await until(()=>location.hash==='#/edition'&&document.querySelectorAll('.empty').length===12);
    location.hash='#/grilles';await until(()=>cards().length===3);
    const created=!!cards()[2].querySelector('[data-testid=board-open]');
    let sheet=null,file='';const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
    URL.createObjectURL=blob=>{sheet=blob;return create.call(URL,blob);};
    HTMLAnchorElement.prototype.click=function(){if(this.download)file=this.download;else click.call(this);};
    cards()[opened].querySelector('[data-testid=board-spreadsheet]').click();await until(()=>sheet&&file);
    URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;
    const head=new Uint8Array(await sheet.slice(0,2).arrayBuffer());
    const xlsx=file.endsWith('.xlsx')&&head[0]===0x50&&head[1]===0x4b&&(await sheet.text()).includes('banane');
    cards()[opened].querySelector('[data-testid=board-use]').click();
    await until(()=>location.hash==='#/'&&document.querySelectorAll('app-tile button').length===6);await sleep(900);
    return JSON.stringify({created,xlsx});`));
  await a.reload();
  const boardsAfter = JSON.parse(await run(a, `const cards=()=>[...document.querySelectorAll('[data-testid=board-card]')];
    await until(()=>document.querySelectorAll('app-tile button').length===6);
    location.hash='#/grilles';await until(()=>cards().length===3);
    cards()[2].querySelector('[data-testid=board-delete]').click();
    (await until(()=>document.querySelector('[data-testid=delete-confirm]'))).click();
    await until(()=>cards().length===2);await sleep(100);
    return JSON.stringify({focus:document.activeElement?.tagName});`));
  check('grilles : grille vide créée et ouverte, mots exportés en .xlsx, retour à la grille d\'exemple conservé au rechargement, suppression confirmée',
    boards.created && boards.xlsx && boardsAfter.focus === 'H1', JSON.stringify({boards, boardsAfter}));

  // Générateur : une grille à partir d'une liste de mots, sur petit écran ; un mot connu a son image.
  await a.viewport(320, 640);
  const words = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const cards=()=>[...document.querySelectorAll('[data-testid=board-card]')];
    location.hash='#/grilles';await until(()=>cards().length===2);const opened=cards().findIndex(c=>c.querySelector('[data-testid=board-open]'));
    const type=(s,v)=>{const e=q(s);e.value=v;e.dispatchEvent(new Event('input'));};
    q('input[name=content][value=words]').click();await until(()=>q('[data-testid=word-list]'));
    type('[data-testid=new-name]','Maison');type('[data-testid=word-list]','une maison, zzyzx, pomme de terre');
    q('app-word-list-form details').open=true;await sleep(200);
    const small=[...document.querySelectorAll('app-word-list-form :is(textarea,input,select,summary)')].filter(e=>e.getBoundingClientRect().height<44).map(e=>e.id||e.tagName);
    const overflow=document.documentElement.scrollWidth-innerWidth;
    q('[data-testid=board-create]').click();
    await until(()=>location.hash==='#/edition'&&document.querySelectorAll('app-edit-tile').length===3);
    const image=await until(()=>q('app-edit-tile img')?.naturalWidth>0);
    const made={image,status:q('[data-testid=edit-status]').textContent.trim(),names:[...document.querySelectorAll('app-edit-tile')].map(t=>t.textContent.trim())};
    location.hash='#/grilles';await until(()=>cards().length===3);
    cards()[2].querySelector('[data-testid=board-delete]').click();
    (await until(()=>q('[data-testid=delete-confirm]'))).click();await until(()=>cards().length===2);
    cards()[opened].querySelector('[data-testid=board-use]').click();await until(()=>location.hash==='#/');await sleep(900);
    return JSON.stringify({small,overflow,...made});`));
  await a.viewport(1280, 900);
  check('générateur : grille créée à partir d\'une liste de mots, pictogramme trouvé, champs ≥ 44 px à 320 px',
    !words.small.length && words.overflow <= 0 && words.image && /^Grille créée : [12] mots sur 3 /.test(words.status)
    && words.names.join('|') === 'une maison|zzyzx|pomme de terre', JSON.stringify(words));

  // Profils : création (grille vide, en anglais), chacun garde sa langue et ses grilles, rechargement, suppression.
  const profiles = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const cards=()=>[...document.querySelectorAll('[data-testid=profile-card]')];
    location.hash='#/profils';await until(()=>cards().length>0);const count=cards().length;
    const opened=cards().findIndex(c=>c.querySelector('[data-testid=profile-open-mark]'));
    const name=q('#new-profile');name.value='Léa';name.dispatchEvent(new Event('input'));q('input[name=content][value=empty]').click();await sleep(100);
    q('[data-testid=profile-create]').click();await until(()=>cards().length===count+1&&cards()[count].querySelector('[data-testid=profile-open-mark]'));
    q('.app-header__languages [lang=en]').click();await until(()=>document.documentElement.lang==='en');
    location.hash='#/';const empty=await until(()=>q('.board-nav__title'))&&document.querySelectorAll('app-tile').length===0;await sleep(900);
    return JSON.stringify({count,opened,empty});`));
  await a.reload();
  const profilesAfter = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const cards=()=>[...document.querySelectorAll('[data-testid=profile-card]')];
    location.hash='#/profils';await until(()=>cards().length===${profiles.count + 1}&&q('[data-testid=profile-open-mark]'));
    const kept=!!cards()[${profiles.count}].querySelector('[data-testid=profile-open-mark]')&&document.documentElement.lang==='en';
    cards()[${profiles.opened}].querySelector('[data-testid=profile-open]').click();
    await until(()=>cards()[${profiles.opened}].querySelector('[data-testid=profile-open-mark]')&&document.documentElement.lang==='fr');
    await until(()=>cards()[${profiles.count}].querySelector('[data-testid=profile-delete]')).then(b=>b.click());
    (await until(()=>q('[data-testid=profile-delete-confirm]'))).click();await until(()=>cards().length===${profiles.count});await sleep(100);
    const focus=document.activeElement?.tagName;
    location.hash='#/';await until(()=>document.querySelectorAll('app-tile button').length===6);
    return JSON.stringify({kept,focus});`));
  check('profils : création avec une grille vide, langue propre à chacun, profil retrouvé au rechargement, retour au premier, suppression',
    profiles.empty && profilesAfter.kept && profilesAfter.focus === 'H1', JSON.stringify({profiles, profilesAfter}));

  // Contrôles d'accessibilité automatiques sur chaque page (complément, pas un audit complet).
  const audit = [];
  for (const route of ROUTES) {
    const problems = JSON.parse(await run(a, `location.hash='#/${route}';await sleep(200);await until(()=>document.querySelector('main h1'));await sleep(300);
      const out=[];const visible=el=>el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden';
      const text=el=>(el?.textContent??'').replace(/\\s+/g,' ').trim();
      const name=el=>{const by=el.getAttribute('aria-labelledby');if(by)return by.split(' ').map(id=>text(document.getElementById(id))).join(' ').trim();
        if(el.getAttribute('aria-label'))return el.getAttribute('aria-label').trim();
        if(el.id){const l=document.querySelector('label[for="'+CSS.escape(el.id)+'"]');if(l&&text(l))return text(l);}
        const wrap=el.closest('label');if(wrap&&text(wrap))return text(wrap);
        return text(el)||el.getAttribute('title')||[...el.querySelectorAll('img[alt]')].map(i=>i.alt).join(' ').trim();};
      if(!document.documentElement.lang)out.push('html sans lang');
      const h1=[...document.querySelectorAll('h1')].filter(visible);if(h1.length!==1)out.push(h1.length+' h1');
      let level=0;for(const h of [...document.querySelectorAll('h1,h2,h3,h4')].filter(visible)){const n=+h.tagName[1];if(level&&n>level+1)out.push('titre '+h.tagName+' après h'+level);level=n;}
      for(const tag of ['header','nav','main'])if(!document.querySelector(tag))out.push('pas de '+tag);
      const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);const dup=ids.filter((id,i)=>ids.indexOf(id)!==i);if(dup.length)out.push('id en double : '+dup.join(','));
      for(const img of document.querySelectorAll('img'))if(!img.hasAttribute('alt'))out.push('img sans alt : '+img.src);
      const controls=[...document.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')].filter(visible);
      for(const c of controls)if(!name(c))out.push('sans nom : '+c.outerHTML.slice(0,80));
      for(const c of controls){
        if(c.classList.contains('skip-link')||c.closest('p,li')&&c.tagName==='A')continue;
        const target=c.matches('input[type=radio],input[type=checkbox]')?c.closest('label')??c:c;
        const r=target.getBoundingClientRect();if(r.width<43.5||r.height<43.5)out.push('cible '+Math.round(r.width)+'×'+Math.round(r.height)+' : '+name(c).slice(0,40));
      }
      return JSON.stringify(out);`));
    if (problems.length) audit.push(`/${route} : ${problems.join(' ; ')}`);
  }
  check(`${ROUTES.length} pages : un h1, titres sans saut, zones header/nav/main, noms accessibles, alt, id uniques, cibles ≥ 44 px`,
    audit.length === 0, audit.join(' | '));
  await a.viewport(1280, 900);

  // Aide : le sommaire mène à une section et y met le focus, sans revenir au titre de la page.
  const help = JSON.parse(await run(a, `location.hash='#/aide';await until(()=>document.querySelector('.toc a'));await sleep(200);
    const link=[...document.querySelectorAll('.toc a')].find(l=>l.getAttribute('href').endsWith('#clavier'));
    link.click();await sleep(400);
    return JSON.stringify({focus:document.activeElement?.id,top:Math.round(document.activeElement.getBoundingClientRect().top),
      hash:location.hash,rows:document.querySelectorAll('#clavier tbody tr').length,
      glossary:document.querySelectorAll('[data-testid=glossary] dt').length});`));
  check('aide : le sommaire mène à la section « clavier » (focus sur son titre, visible), lexique affiché',
    help.focus === 'clavier-title' && help.top >= 0 && help.top < 400 && help.rows >= 5 && help.glossary >= 10, JSON.stringify(help));

  // Application installable : manifeste valide, icônes présentes.
  const manifest = JSON.parse(await run(a, `const link=document.querySelector('link[rel=manifest]');
    const m=await (await fetch(link.href)).json();
    const icons=await Promise.all(m.icons.map(async i=>(await fetch(new URL(i.src,link.href))).ok));
    return JSON.stringify({name:m.short_name,display:m.display,start:m.start_url,icons,maskable:m.icons.some(i=>i.purpose==='maskable')});`));
  check('manifeste d\'application (nom, affichage autonome, icônes 192/512 et maskable présentes)',
    manifest.name === 'AugCom' && manifest.display === 'standalone' && manifest.icons.length === 3 && manifest.icons.every(Boolean) && manifest.maskable,
    JSON.stringify(manifest));

  // Import TD Snap : base SQLite lue dans le navigateur, résumé, ajout, puis grille utilisée.
  const snap = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const tiles=()=>[...document.querySelectorAll('app-tile button')];
    location.hash='#/donnees';await until(()=>q('[data-testid=import-file]'));
    const bytes=Uint8Array.from(atob('${await snapFixture()}'),c=>c.charCodeAt(0));
    const transfer=new DataTransfer();transfer.items.add(new File([bytes],'essai.spb'));
    q('[data-testid=import-file]').files=transfer.files;q('[data-testid=import-file]').dispatchEvent(new Event('change'));
    await until(()=>q('[data-testid=import-confirm]'));
    const summary=q('[data-testid=import-summary]').textContent.trim(),losses=q('[data-testid=snap-losses]')?.textContent.trim();
    const wide=document.documentElement.scrollWidth>innerWidth;
    q('[data-testid=import-confirm]').click();await until(()=>q('.messages .ac-message--success'));
    const done=q('.messages').textContent.trim();
    location.hash='#/grilles';const card=()=>[...document.querySelectorAll('[data-testid=board-card]')].find(c=>c.textContent.includes('Essai Snap'));
    await until(card);card().querySelector('[data-testid=board-use]').click();
    await until(()=>tiles().some(t=>t.textContent.includes('soleil')));
    const image=!!await until(()=>tiles().find(t=>t.textContent.includes('soleil')).querySelector('img')?.naturalWidth);
    tiles().find(t=>t.textContent.includes('jeux')).click();await until(()=>tiles().some(t=>t.textContent.includes('balle')));
    return JSON.stringify({summary,losses,wide,done,image});`));
  check('import TD Snap : résumé et cases non reprises affichés, grille ajoutée, pictogramme du même mot, dossier ouvert',
    snap.summary.includes('« Essai Snap » (2 pages)') && snap.losses?.includes('non reprises : 1') && !snap.wide
    && snap.done.includes('1 sur 1') && snap.image, JSON.stringify(snap));

  // Import LifeCompanion : archive décompressée dans le navigateur, liste de touches en pages, menu, jeu écarté.
  const life = JSON.parse(await run(a, `const q=s=>document.querySelector(s);const tiles=()=>[...document.querySelectorAll('app-tile button')];
    const tile=text=>tiles().find(t=>t.textContent.includes(text));
    location.hash='#/donnees';await until(()=>q('[data-testid=import-file]'));
    const bytes=Uint8Array.from(atob('${lifeCompanionFixture()}'),c=>c.charCodeAt(0));
    const transfer=new DataTransfer();transfer.items.add(new File([bytes],'essai.lccm'));
    q('[data-testid=import-file]').files=transfer.files;q('[data-testid=import-file]').dispatchEvent(new Event('change'));
    await until(()=>q('[data-testid=import-confirm]'));
    const summary=q('[data-testid=import-summary]').textContent.trim(),losses=q('[data-testid=snap-losses]')?.textContent.trim();
    q('[data-testid=import-confirm]').click();await until(()=>q('.messages .ac-message--success'));
    const done=q('.messages').textContent.trim();
    location.hash='#/grilles';const card=()=>[...document.querySelectorAll('[data-testid=board-card]')].find(c=>c.textContent.includes('Essai LC'));
    await until(card);card().querySelector('[data-testid=board-use]').click();await until(()=>tile('étoile'));
    const image=!!await until(()=>tile('étoile').querySelector('img')?.naturalWidth);
    tile('maison').click();await until(()=>tile('porte'));
    tile('Menu').click();await until(()=>tile('picto'));const menu=tiles().length;
    tile('Clavier').click();await until(()=>tile('lettre a'));
    tile('Menu').click();await until(()=>tile('picto'));tile('picto').click();await until(()=>tile('étoile'));
    location.hash='#/grilles';const example=()=>[...document.querySelectorAll('[data-testid=board-card]')].find(c=>c.textContent.includes('Pages : 6'));
    await until(example);example().querySelector('[data-testid=board-use]').click();await until(()=>tiles().length===6);
    return JSON.stringify({summary,losses,done,image,menu});`));
  check('import LifeCompanion : dossiers en pages, image de l\'archive, menu, page non reprise signalée',
    life.summary.includes('« Essai LC » (4 pages)') && life.losses?.includes('non reprises : 1') && life.done.includes('1 sur 1')
    && life.image && life.menu === 2, JSON.stringify(life));

  // Pictogrammes : catalogue lu, licences affichées, recherche (Web Worker) avec faute de frappe.
  const pictograms = JSON.parse(await run(a, `location.hash='#/a-propos';
    await until(()=>document.querySelector('[data-testid=libraries], [data-testid=pictograms-missing]'));
    const libraries=[...document.querySelectorAll('[data-testid=libraries] h3')].map(h=>h.textContent.trim());
    const input=document.querySelector('[data-testid=picto-query]');
    input.value='solei';input.dispatchEvent(new Event('input'));
    input.closest('form').requestSubmit();
    await until(()=>document.querySelector('[data-testid=picto-results] img'));
    const img=document.querySelector('[data-testid=picto-results] img');
    await until(()=>img.complete&&img.naturalWidth>0);
    return JSON.stringify({libraries,words:[...document.querySelectorAll('.result__word')].map(w=>w.textContent.trim()),
      worker:performance.getEntriesByType('resource').some(e=>/worker-[A-Z0-9]+\.js$/.test(e.name)),image:img.naturalWidth>0});`));
  check('pictogrammes : bibliothèques et licences affichées, recherche « solei » → « soleil » dans un Web Worker, image affichée',
    pictograms.libraries.length >= 1 && pictograms.words[0] === 'soleil' && pictograms.worker && pictograms.image, JSON.stringify(pictograms));

  // Hors ligne : service worker actif, puis rechargement sans réseau.
  const sw = JSON.parse(await run(a, `const reg=await navigator.serviceWorker.ready;
    await until(()=>document.querySelector('[data-testid=offline-state]')?.dataset.state==='ready');
    const keys=await caches.keys();return JSON.stringify({active:!!reg.active,keys});`));
  await a.reload();
  const controlled = JSON.parse(await run(a, `await until(()=>document.querySelector('main h1'));return JSON.stringify(!!navigator.serviceWorker.controller);`));
  server.offline = true;
  let offline;
  try {
    await a.navigate(base + '#/');
    offline = JSON.parse(await run(a, `await until(()=>document.querySelectorAll('app-tile button').length===6);
      document.querySelector('app-tile button').click();await sleep(100);
      const words=[...document.querySelectorAll('app-sentence-bar li button')].map(b=>b.textContent.trim());
      location.hash='#/a-propos';
      await until(()=>document.querySelector('[data-testid=libraries]'));
      const input=document.querySelector('[data-testid=picto-query]');
      input.value='soleil';input.dispatchEvent(new Event('input'));input.closest('form').requestSubmit();
      const img=await until(()=>document.querySelector('[data-testid=picto-results] img'));
      await until(()=>img.complete);await sleep(200);
      return JSON.stringify({words,image:img.naturalWidth>0,
        failed:(await fetch('index.html').then(()=>false).catch(()=>true))});`));
  } finally {
    server.offline = false;
  }
  await run(a, `document.querySelector('app-sentence-bar [data-testid=clear]')?.click();location.hash='#/';await sleep(100);return 1;`);
  check('hors ligne : service worker actif, application, page chargée à la demande et pictogramme déjà vu disponibles sans réseau',
    sw.active && sw.keys.some(k => k.startsWith('augcom-app-')) && controlled && offline.words.length === 1 && offline.image,
    JSON.stringify({sw, controlled, offline}));

  // Aucune requête hors de l'application (fonctionnement hors ligne).
  const external = JSON.parse(await run(a, `return JSON.stringify(performance.getEntriesByType('resource').map(e=>e.name).filter(n=>!n.replace(/^blob:/,'').startsWith(location.origin)));`));
  check('aucune requête vers un serveur externe', external.length === 0, external.join(', '));

  check('aucune erreur JavaScript ni console.error pendant les parcours', a.errors.length === 0, a.errors.slice(0, 5).join(' | '));
  check('aucune ressource manquante (404)', missing.length === 0, missing.join(', '));
}

// ─── Exécution ───────────────────────────────────────────────────────────────

async function runBrowser(name, exe) {
  const results = [];
  const check = (label, ok, detail = '') => {
    results.push(!!ok);
    console.log(`${ok ? '  OK  ' : '  ÉCHEC'} ${label}${detail && !ok ? ' — ' + detail : ''}`);
  };
  const server = await startServer();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), `augcom-e2e-${name}-`));
  let browser = null;
  try {
    browser = name === 'firefox' ? await launchFirefox(exe, profile) : await launchChromium(exe, profile);
    console.log(`\n${browser.version}`);
    await scenarios(browser, server.base, server.missing, check, server.state);
  } catch (error) {
    check('exécution des scénarios', false, error?.stack ?? String(error));
  } finally {
    await browser?.close();
    server.close();
    await sleep(800); // laisse le navigateur libérer son profil
    try { fs.rmSync(profile, {recursive: true, force: true}); } catch { /* fichier encore verrouillé : dossier temporaire */ }
  }
  const failed = results.filter(ok => !ok).length;
  console.log(`  ${browser?.version ?? name} : ${results.length - failed}/${results.length} vérifications réussies`);
  return failed === 0;
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error(`Application construite introuvable (${DIST}) : lancer d'abord « npm run build ».`);
  process.exit(1);
}

const requested = process.argv.slice(2);
const names = requested.length ? requested : Object.keys(CANDIDATES);
let success = true;
for (const name of names) {
  if (!CANDIDATES[name]) {
    console.error(`Navigateur inconnu : ${name} (chrome, edge ou firefox).`);
    success = false;
    continue;
  }
  const exe = findBrowser(name);
  if (!exe) {
    // Navigateur explicitement demandé : erreur ; sinon simplement ignoré.
    console.log(`\n${name} : introuvable${requested.length ? '' : ', ignoré'} (variable ${CANDIDATES[name].env} pour l'indiquer).`);
    if (requested.length) success = false;
    continue;
  }
  success = await runBrowser(name, exe) && success;
}
process.exit(success ? 0 : 1);
