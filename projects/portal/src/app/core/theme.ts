// Tema del área de clientes = el de la tienda (panel → Tienda → Apariencia): colores, modo, bordes, fondo y fuente.
export interface Theme { mode: 'dark' | 'light'; primary: string; accent: string; hero_from: string; hero_to: string; radius: string }

// #rrggbb → «L% C H» (OKLCH, el formato de las variables de DaisyUI 4).
function oklch(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const lin = (c: number) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const r = lin((n >> 16) & 255), g = lin((n >> 8) & 255), b = lin(n & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  let H = (Math.atan2(B, A) * 180) / Math.PI; if (H < 0) H += 360;
  return [L, Math.sqrt(A * A + B * B), H];
}
const v = ([L, C, H]: [number, number, number]) => `${(L * 100).toFixed(2)}% ${C.toFixed(4)} ${H.toFixed(2)}`;
const content = (hex: string) => (oklch(hex)[0] > 0.68 ? '0% 0 0' : '100% 0 0'); // texto negro sobre colores claros
const RADII: Record<string, [string, string, string]> = { none: ['0', '0', '0'], sm: ['.25rem', '.25rem', '.5rem'], md: ['.5rem', '.5rem', '1rem'], lg: ['1rem', '.5rem', '1.9rem'], xl: ['1.5rem', '1rem', '2rem'] };

export function applyTheme(t: Theme, fontStack: string, fontUrl: string | null) {
  const root = document.documentElement;
  root.setAttribute('data-theme', t.mode === 'light' ? 'light' : 'dark');
  const [box, btn, badge] = RADII[t.radius] || RADII['lg'];
  const css = `${fontUrl ? `@font-face{font-family:"PortalFont";src:url("${fontUrl}") format("woff2");font-display:swap}` : ''}
:root,[data-theme]{--p:${v(oklch(t.primary))};--pc:${content(t.primary)};--a:${v(oklch(t.accent))};--ac:${content(t.accent)};--rounded-box:${box};--rounded-btn:${btn};--rounded-badge:${badge}}
html,body{font-family:${fontUrl ? '"PortalFont",' : ''}${fontStack}}
.hero-bg{background:linear-gradient(135deg,${t.hero_from} 0%,${t.hero_to} 100%)}`;
  let el = document.getElementById('portal-theme') as HTMLStyleElement | null;
  if (!el) { el = document.createElement('style'); el.id = 'portal-theme'; document.head.appendChild(el); }
  el.textContent = css;
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.setAttribute('content', t.hero_from);
}
