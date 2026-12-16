/** Fichier d'une archive, lu seulement à la demande. */
export interface ZipEntry {
  name: string;
  read(): Promise<Blob>;
}

const END_SIGNATURE = 0x06054b50;
const ENTRY_SIGNATURE = 0x02014b50;
const END_LENGTH = 22;
const MAX_COMMENT = 0xffff;
const STORED = 0;
const DEFLATED = 8;

/** L'en-tête est celui d'une archive ZIP. */
export async function isZipFile(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  return head.length === 4 && head[0] === 0x50 && head[1] === 0x4b && head[2] === 3 && head[3] === 4;
}

/**
 * Sommaire d'une archive ZIP. Seul le sommaire est lu en mémoire : une archive de 60 Mo ne
 * coûte que les fichiers réellement demandés. Lève une erreur si l'archive est abîmée
 * (ZIP64 et archives chiffrées ne sont pas prises en charge).
 */
export async function readZip(file: Blob): Promise<Map<string, ZipEntry>> {
  const tailStart = Math.max(0, file.size - END_LENGTH - MAX_COMMENT);
  const tail = new DataView(await file.slice(tailStart).arrayBuffer());
  let end = tail.byteLength - END_LENGTH;
  while (end >= 0 && tail.getUint32(end, true) !== END_SIGNATURE) end--;
  if (end < 0) throw new Error('ZIP : sommaire introuvable');
  const count = tail.getUint16(end + 10, true);
  const size = tail.getUint32(end + 12, true);
  const start = tail.getUint32(end + 16, true);
  const directory = new DataView(await file.slice(start, start + size).arrayBuffer());

  const entries = new Map<string, ZipEntry>();
  let at = 0;
  for (let i = 0; i < count; i++) {
    if (directory.getUint32(at, true) !== ENTRY_SIGNATURE) throw new Error('ZIP : sommaire abîmé');
    const method = directory.getUint16(at + 10, true);
    const compressed = directory.getUint32(at + 20, true);
    const nameLength = directory.getUint16(at + 28, true);
    const offset = directory.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(directory.buffer, at + 46, nameLength));
    if (!name.endsWith('/')) entries.set(name, {name, read: () => readEntry(file, offset, compressed, method)});
    at += 46 + nameLength + directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true);
  }
  return entries;
}

async function readEntry(file: Blob, offset: number, compressed: number, method: number): Promise<Blob> {
  // Les longueurs de l'en-tête local peuvent différer de celles du sommaire.
  const header = new DataView(await file.slice(offset, offset + 30).arrayBuffer());
  const start = offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const data = file.slice(start, start + compressed);
  if (method === STORED) return data;
  if (method !== DEFLATED) throw new Error(`ZIP : compression ${method} inconnue`);
  return new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
}
