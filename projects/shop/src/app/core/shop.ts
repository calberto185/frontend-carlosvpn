import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { I18n } from './i18n';
import { guessCountry } from './geo';
import { Theme, applyTheme } from './theme';

export interface Country { code: string; name: string; native?: string; currency: string }
export interface Price { amount: number; currency: string }
export interface Plan { id: string; name: string; description: string; features: string[]; duration_days: number; hwid_limit: number; traffic: { mode: string; gb?: number }; main: boolean; badge?: string; price: Price }
export interface Catalog { country: Country; plans: Plan[]; methods: { id: string; type: string; automatic: boolean; name: string }[] }
export interface Config {
  lang: string; languages: { enabled: string[]; default: string }; brand: string; theme: Theme; font: string; font_stack: string; font_url: string | null;
  logo_url: string | null; favicon_url: string | null; sections: { features: boolean; how: boolean; methods: boolean }; strings: Record<string, string>;
  meta: { title: string; description: string }; support_url: string; bot_url: string; wa_url?: string | null; contact_email?: string; portal_url: string; country_hint: string | null;
}
export interface CartItem { plan_id: string; country: string; name: string; price: Price; duration_days: number }

const COUNTRY_KEY = 'cvpn_shop_country', CART_KEY = 'cvpn_shop_cart';
const read = <T>(k: string): T | null => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } };
const write = (k: string, v: unknown) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } };

// Estado de la tienda: configuración (panel → Tienda), país (detectado o elegido), catálogo de ese país y carrito.
@Injectable({ providedIn: 'root' })
export class Shop {
  private http = inject(HttpClient); private i18n = inject(I18n); private title = inject(Title);
  config = signal<Config | null>(null);
  countries = signal<Country[]>([]);
  country = signal('');
  detected = signal<string | null>(null);
  unavailable = signal(false);
  catalog = signal<Catalog | null>(null);
  loading = signal(true); error = signal(false);
  cart = signal<CartItem | null>(read<CartItem>(CART_KEY));
  private ready: Promise<void> | null = null;

  init() { return (this.ready ||= this.boot()); }
  private async boot() {
    this.loading.set(true); this.error.set(false);
    try {
      const wanted = new URLSearchParams(location.search).get('lang') || this.i18n.preferred();
      const [, cs] = await Promise.all([this.loadConfig(wanted), firstValueFrom(this.http.get<{ countries: Country[] }>('/api/shop/countries'))]);
      this.countries.set(cs.countries);
      const sell = new Set(cs.countries.map((c) => c.code));
      const saved = read<string>(COUNTRY_KEY);
      const guess = this.config()?.country_hint || guessCountry();
      this.detected.set(guess);
      const pick = saved && sell.has(saved) ? saved : guess && sell.has(guess) ? guess : '';
      this.unavailable.set(!pick && !!guess);
      await this.setCountry(pick || cs.countries[0]?.code || '', false);
    } catch { this.error.set(true); this.ready = null; }
    finally { this.loading.set(false); }
  }
  private async loadConfig(lang: string) {
    const c = await firstValueFrom(this.http.get<Config>('/api/shop/config', { params: lang ? { lang } : {} }));
    this.config.set(c);
    this.i18n.apply(c.lang, c.strings, c.languages.enabled);
    applyTheme(c.theme, c.font_stack, c.font_url);
    if (c.favicon_url) { let l = document.querySelector('link[rel="icon"]') as HTMLLinkElement | null; if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); } l.href = c.favicon_url; }
    this.title.setTitle(c.meta.title || `${this.i18n.t('meta.title')} · ${c.brand}`);
  }
  async setLang(l: string) {
    this.i18n.remember(l);
    await this.loadConfig(l);
    await this.loadCatalog();
  }
  async setCountry(code: string, remember = true) {
    if (!code) return;
    this.country.set(code);
    if (remember) { write(COUNTRY_KEY, code); this.unavailable.set(false); }
    await this.loadCatalog();
  }
  async loadCatalog() {
    try {
      const c = await firstValueFrom(this.http.get<Catalog>('/api/shop/catalog', { params: { country: this.country(), lang: this.i18n.lang() } }));
      this.catalog.set(c); this.error.set(false);
      // El carrito sigue al país elegido: precio y nombre al día (o se vacía si ese plan no existe aquí).
      const it = this.cart();
      if (it) { const p = c.plans.find((x) => x.id === it.plan_id); this.setCart(p ? this.toItem(p, c.country.code) : null); }
    } catch { this.catalog.set(null); this.error.set(true); }
  }
  private toItem = (p: Plan, country: string): CartItem => ({ plan_id: p.id, country, name: p.name, price: p.price, duration_days: p.duration_days });
  add(p: Plan) { this.setCart(this.toItem(p, this.country())); }
  setCart(it: CartItem | null) { this.cart.set(it); write(CART_KEY, it); }
  // Pago en el área de clientes del mismo dominio (mivpn.carlosvm.me o el respaldo).
  checkoutUrl() {
    const it = this.cart(), c = this.config();
    if (!it || !c) return '';
    let ref = ''; try { ref = localStorage.getItem('cvpn_ref') || ''; } catch { /* */ }
    return `${c.portal_url}/comprar?plan=${encodeURIComponent(it.plan_id)}&country=${it.country}&lang=${this.i18n.lang()}${ref ? `&ref=${encodeURIComponent(ref)}` : ''}`;
  }
  dur(days: number) {
    if (days === 365 || days === 366) return this.i18n.t('dur.year1');
    if (days === 30 || days === 31) return this.i18n.t('dur.month1');
    if (days % 30 === 0) return this.i18n.t('dur.months', { n: days / 30 });
    return this.i18n.t('dur.days', { n: days });
  }
  perMonth(p: { price: Price; duration_days: number }) { return p.duration_days > 31 ? this.i18n.money(Math.round((p.price.amount / (p.duration_days / 30)) * 100) / 100, p.price.currency) : ''; }
  countryName(code: string) { return this.countries().find((c) => c.code === code)?.name || code; }
}
