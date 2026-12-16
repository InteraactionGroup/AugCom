/**
 * Écriture d'un classeur `.xlsx` (Office Open XML) sans dépendance : feuilles de textes et de
 * nombres, cellules en gras, largeurs de colonnes, ligne de titres figée et filtrable. Un
 * `.xlsx` est une archive ZIP de fichiers XML ; elle n'est pas compressée, ce qui reste léger
 * ici et fonctionne dans tous les navigateurs.
 */

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export type XlsxCell = string | number | null | {text: string; bold: true};

export interface XlsxSheet {
  /** 31 caractères au plus, sans `[ ] : * ? / \`. */
  name: string;
  rows: XlsxCell[][];
  /** Largeur des premières colonnes, en caractères. */
  widths?: number[];
  /** La première ligne porte les titres des colonnes : gras, figée, avec filtres. */
  header?: boolean;
}

/** Limite d'Excel pour le texte d'une cellule. */
const MAX_TEXT = 32_767;
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const RELATIONSHIPS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const PART_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

export function createXlsx(sheets: readonly XlsxSheet[]): Blob {
  const strings = new Map<string, number>();
  const worksheets = sheets.map((sheet, i) => worksheet(sheet, i === 0, strings));
  const each = (write: (sheet: XlsxSheet, number: number) => string) => sheets.map((sheet, i) => write(sheet, i + 1)).join('');
  const filters = each(({name, rows, header}, number) => (header
    ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${number - 1}" hidden="1">${escapeXml(`'${name.replace(/'/g, '\'\'')}'!${filterRange(rows, '$')}`)}</definedName>`
    : ''));
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="${PACKAGE}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${PART_TYPE}.sheet.main+xml"/>`
      + each((_, number) => `<Override PartName="/xl/worksheets/sheet${number}.xml" ContentType="${PART_TYPE}.worksheet+xml"/>`)
      + `<Override PartName="/xl/styles.xml" ContentType="${PART_TYPE}.styles+xml"/>`
      + `<Override PartName="/xl/sharedStrings.xml" ContentType="${PART_TYPE}.sharedStrings+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="${PACKAGE}/relationships">`
      + `<Relationship Id="rId1" Type="${RELATIONSHIPS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${XML}<workbook xmlns="${MAIN}" xmlns:r="${RELATIONSHIPS}"><sheets>`
      + each(({name}, number) => `<sheet name="${escapeXml(name)}" sheetId="${number}" r:id="rId${number}"/>`)
      + `</sheets>${filters && `<definedNames>${filters}</definedNames>`}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `${XML}<Relationships xmlns="${PACKAGE}/relationships">`
      + each((_, number) => `<Relationship Id="rId${number}" Type="${RELATIONSHIPS}/worksheet" Target="worksheets/sheet${number}.xml"/>`)
      + `<Relationship Id="rId${sheets.length + 1}" Type="${RELATIONSHIPS}/styles" Target="styles.xml"/>`
      + `<Relationship Id="rId${sheets.length + 2}" Type="${RELATIONSHIPS}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`],
    // Deux styles de cellule : 0 = normal, 1 = gras.
    ['xl/styles.xml', `${XML}<styleSheet xmlns="${MAIN}">`
      + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
      + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
      + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
      + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
      + '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>'],
    ...worksheets.map((xml, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, xml]),
    ['xl/sharedStrings.xml', `${XML}<sst xmlns="${MAIN}" uniqueCount="${strings.size}">`
      + [...strings.keys()].map(text => `<si><t xml:space="preserve">${escapeXml(text)}</t></si>`).join('') + '</sst>'],
  ]);
}

function worksheet({rows, widths, header}: XlsxSheet, selected: boolean, strings: Map<string, number>): string {
  const cell = (value: XlsxCell, row: number, column: number): string => {
    if (value === null || value === '') return '';
    const reference = `r="${columnName(column)}${row + 1}"`;
    if (typeof value === 'number') return `<c ${reference}><v>${value}</v></c>`;
    const text = (typeof value === 'string' ? value : value.text).slice(0, MAX_TEXT);
    if (!strings.has(text)) strings.set(text, strings.size);
    const bold = typeof value !== 'string' || (header && row === 0);
    return `<c ${reference}${bold ? ' s="1"' : ''} t="s"><v>${strings.get(text)}</v></c>`;
  };
  const view = `<sheetView${selected ? ' tabSelected="1"' : ''} workbookViewId="0">`
    + (header ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView>';
  const columns = (widths ?? []).map((width, i) => `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join('');
  return `${XML}<worksheet xmlns="${MAIN}"><sheetViews>${view}</sheetViews>${columns && `<cols>${columns}</cols>`}<sheetData>`
    + rows.map((row, r) => `<row r="${r + 1}">${row.map((value, c) => cell(value, r, c)).join('')}</row>`).join('')
    + `</sheetData>${header ? `<autoFilter ref="${filterRange(rows)}"/>` : ''}</worksheet>`;
}

/** Plage des titres à la dernière ligne : « A1:H20 », ou « $A$1:$H$20 ». */
function filterRange(rows: XlsxCell[][], lock = ''): string {
  return `${lock}A${lock}1:${lock}${columnName(Math.max(0, (rows[0]?.length ?? 1) - 1))}${lock}${Math.max(1, rows.length)}`;
}

/** 0 → « A », 25 → « Z », 26 → « AA ». */
export function columnName(index: number): string {
  return (index >= 26 ? columnName(Math.floor(index / 26) - 1) : '') + String.fromCharCode(65 + index % 26);
}

/** Échappe le texte ; les caractères interdits en XML sont retirés, « _x0041_ » (code d'Excel) est protégé. */
function escapeXml(text: string): string {
  return text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
    .replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// ─── Archive ZIP (fichiers non compressés) ───────────────────────────────────

function zip(files: [name: string, content: string][]): Blob {
  const encoder = new TextEncoder();
  const body: Uint8Array<ArrayBuffer>[] = [];
  const directory: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  let directorySize = 0;
  for (const [name, content] of files) {
    const path = encoder.encode(name);
    const data = encoder.encode(content);
    // Version 2.0, noms en UTF-8, sans compression, date fixe (1er janvier 1980), contrôle, tailles, longueur du nom.
    const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc32(data), 4], [data.length, 4], [data.length, 4], [path.length, 2], [0, 2]];
    const local = fields([[0x04034b50, 4], ...common]);
    const entry = fields([[0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]]);
    body.push(local, path, data);
    directory.push(entry, path);
    offset += local.length + path.length + data.length;
    directorySize += entry.length + path.length;
  }
  const end = fields([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [directorySize, 4], [offset, 4], [0, 2]]);
  return new Blob([...body, ...directory, end], {type: XLSX_TYPE});
}

/** Nombres écrits à la suite, octet de poids faible en premier. */
function fields(values: number[][]): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(values.flatMap(([value, size]) => Array.from({length: size}, (_, i) => (value >>> (8 * i)) & 0xff)));
}

const CRC_TABLE = Uint32Array.from({length: 256}, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
