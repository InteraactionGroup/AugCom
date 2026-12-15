/** Couleur CSS (nom, #rgb, #rrggbb…) au format `#rrggbb` attendu par `<input type="color">`. */
export function toHexColor(color: string): string {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return '#000000';
  context.fillStyle = color.trim();
  const value = context.fillStyle;
  if (value.startsWith('#')) return value;
  // Couleur avec transparence : le navigateur répond « rgba(r, g, b, a) ».
  const channels = value.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? [0, 0, 0];
  return '#' + channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('');
}

/** Rapport de contraste WCAG entre deux couleurs opaques (1 à 21). */
export function contrastRatio(first: string, second: string): number {
  const [low, high] = [luminance(first), luminance(second)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

function luminance(color: string): number {
  const hex = toHexColor(color);
  const [r, g, b] = [1, 3, 5].map(start => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
