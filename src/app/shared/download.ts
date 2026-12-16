/** Propose un fichier JSON au téléchargement. */
export function downloadJson(document: Document, content: string, name: string): void {
  downloadBlob(document, new Blob([content], {type: 'application/json'}), name);
}

/** Propose un fichier au téléchargement (seul accès direct au DOM, sans alternative). */
export function downloadBlob(document: Document, content: Blob, name: string): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Nom de fichier sans caractère interdit par les systèmes de fichiers courants. */
export function safeFileName(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/^[\s.]+|[\s.]+$/g, '').slice(0, 80);
  return cleaned || 'augcom';
}
