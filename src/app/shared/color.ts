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

export type ColorName = 'white' | 'black' | 'grey' | 'red' | 'orange' | 'brown' | 'yellow' | 'green' | 'turquoise' | 'blue' | 'purple' | 'pink';

/** Nom simple et ton d'une couleur (d'après sa teinte et sa clarté), pour la dire sans la montrer. */
export function describeColor(color: string): {name: ColorName; tone: 'light' | 'dark' | null} {
  const hex = toHexColor(color);
  const [r, g, b] = [1, 3, 5].map(start => parseInt(hex.slice(start, start + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const light = max - range / 2;
  if (light > 0.95) return {name: 'white', tone: null};
  if (light < 0.07) return {name: 'black', tone: null};
  const tone = light > 0.7 ? 'light' : light < 0.3 ? 'dark' : null;
  if (range / (1 - Math.abs(2 * light - 1)) < 0.12) return {name: 'grey', tone};

  const sector = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range;
  const hue = (sector * 60 + 360) % 360;
  if (hue < 15 || hue >= 345) return light > 0.75 ? {name: 'pink', tone: null} : {name: 'red', tone};
  if (hue < 45) return light < 0.42 ? {name: 'brown', tone: null} : {name: 'orange', tone};
  if (hue < 70) return {name: 'yellow', tone};
  if (hue < 160) return {name: 'green', tone};
  if (hue < 195) return {name: 'turquoise', tone};
  if (hue < 255) return {name: 'blue', tone};
  return {name: hue < 295 ? 'purple' : 'pink', tone};
}
