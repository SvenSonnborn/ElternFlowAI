/**
 * Farbrechnung für Token-Tests: Kontrast nach WCAG 2.2 und der Abstand zweier
 * Farben im OKLab-Raum. WCAG misst nur Hell gegen Dunkel; ob zwei Farben
 * voneinander zu unterscheiden sind, sagt erst der Abstand.
 */
type Rgb = [number, number, number];

/** Lineare RGB-Werte (0–1) einer `#RRGGBB`-Farbe. */
function linear(hex: string): Rgb {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error(`Keine #RRGGBB-Farbe: ${hex}`);
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(1), channel(3), channel(5)];
}

const dot = (a: Rgb, b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Kontrastverhältnis zweier deckender Farben, 1 bis 21. */
export function contrast(a: string, b: string): number {
  const luminance = (hex: string) => dot(linear(hex), [0.2126, 0.7152, 0.0722]);
  const [la, lb] = [luminance(a), luminance(b)];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `color` mit Deckkraft `alpha` über `background`, wie `${color}26` auf einer Karte. */
export function blend(color: string, background: string, alpha: number): string {
  const mixed = [1, 3, 5].map((i) => {
    const [top, bottom] = [color, background].map((hex) => parseInt(hex.slice(i, i + 2), 16));
    return Math.round(top! * alpha + bottom! * (1 - alpha))
      .toString(16)
      .padStart(2, "0");
  });
  return `#${mixed.join("")}`;
}

/** Farbfehlsichtigkeit bei voller Ausprägung (Machado u. a. 2009), auf linearem RGB. */
const VISION = {
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protan: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deutan: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
} satisfies Record<string, [Rgb, Rgb, Rgb]>;

/** Abstand zweier Farben in OKLab × 100, wahlweise wie bei Rot- oder Grünblindheit gesehen. */
export function colorDistance(
  a: string,
  b: string,
  vision: keyof typeof VISION = "normal",
): number {
  const oklab = (hex: string): Rgb => {
    const rgb = linear(hex);
    const seen = VISION[vision].map((row) => Math.min(1, Math.max(0, dot(row, rgb)))) as Rgb;
    const lms: Rgb = [
      Math.cbrt(dot(seen, [0.4122214708, 0.5363325363, 0.0514459929])),
      Math.cbrt(dot(seen, [0.2119034982, 0.6806995451, 0.1073969566])),
      Math.cbrt(dot(seen, [0.0883024619, 0.2817188376, 0.6299787005])),
    ];
    return [
      dot(lms, [0.2104542553, 0.793617785, -0.0040720468]),
      dot(lms, [1.9779984951, -2.428592205, 0.4505937099]),
      dot(lms, [0.0259040371, 0.7827717662, -0.808675766]),
    ];
  };
  const [x, y] = [oklab(a), oklab(b)];
  return 100 * Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
