import {columnName, createXlsx, XLSX_TYPE} from './xlsx';

/** Fichiers d'une archive ZIP non compressée, lus dans l'ordre. */
async function unzip(blob: Blob): Promise<Map<string, string>> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  const files = new Map<string, string>();
  let at = 0;
  while (view.getUint32(at, true) === 0x04034b50) {
    const size = view.getUint32(at + 18, true);
    const name = at + 30;
    const data = name + view.getUint16(at + 26, true);
    files.set(decoder.decode(bytes.subarray(name, data)), decoder.decode(bytes.subarray(data, data + size)));
    at = data + size;
  }
  return files;
}

describe('Classeur .xlsx', () => {
  it('toutes les parties sont du XML valide ; textes partagés, nombres, gras, titres figés et filtrés', async () => {
    const blob = createXlsx([
      {name: 'Arbre', rows: [['un'], [null, {text: 'deux', bold: true}]], widths: [20]},
      {name: 'L\'école', header: true, rows: [['Mot', 'Nombre'], ['un', 3]]},
    ]);
    expect(blob.type).toBe(XLSX_TYPE);
    const files = await unzip(blob);
    for (const [name, content] of files) {
      const parsed = new DOMParser().parseFromString(content, 'application/xml');
      expect(parsed.querySelector('parsererror'), name).toBeNull();
    }
    expect(files.get('xl/worksheets/sheet1.xml')).toContain('<row r="2"><c r="B2" s="1" t="s"><v>1</v></c></row>');
    const second = files.get('xl/worksheets/sheet2.xml')!;
    expect(second).toContain('<c r="A2" t="s"><v>0</v></c><c r="B2"><v>3</v></c>');
    expect(second).toContain('state="frozen"');
    expect(second).toContain('<autoFilter ref="A1:B2"/>');
    expect(files.get('xl/workbook.xml')).toContain('\'L\'\'école\'!$A$1:$B$2');
  });

  it('textes : caractères réservés échappés, caractères interdits retirés, une formule reste un texte', async () => {
    const files = await unzip(createXlsx([{name: 'a', rows: [['<b> & "c"', '\u0001x\ud800', '_x0041_', '=1+1', ' 😀 ']]}]));
    const texts = [...new DOMParser().parseFromString(files.get('xl/sharedStrings.xml')!, 'application/xml').querySelectorAll('t')];
    expect(texts.map(text => text.textContent)).toEqual(['<b> & "c"', 'x', '_x005F_x0041_', '=1+1', ' 😀 ']);
    expect(files.get('xl/worksheets/sheet1.xml')).not.toContain('<f>');
  });

  it('nom des colonnes au-delà de Z', () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });
});
