import { Component, Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';

export type Lang = 'es' | 'en' | 'ru' | 'zh' | 'ar' | 'hi' | 'bn';
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'ru', label: 'Русский' }, { code: 'en', label: 'English' }, { code: 'es', label: 'Español' }, { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' }, { code: 'hi', label: 'हिन्दी' }, { code: 'bn', label: 'বাংলা' },
];
const STORE = 'cvpn_shop_lang';
export const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.code === x);

// Textos e idioma de la tienda. Los textos llegan del backend (los de fábrica con los cambios hechos en el panel → Tienda).
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>('en');
  readonly strings = signal<Record<string, string>>({});
  readonly enabled = signal<Lang[]>(LANGS.map((l) => l.code));
  // Idioma preferido: el elegido aquí antes; si no, el del navegador. El backend decide si está activo.
  preferred(): string {
    try { const s = localStorage.getItem(STORE); if (isLang(s)) return s; } catch { /* sin almacenamiento */ }
    for (const l of navigator.languages || [navigator.language || '']) { const c = String(l).slice(0, 2).toLowerCase(); if (isLang(c)) return c; }
    return '';
  }
  remember(l: string) { try { localStorage.setItem(STORE, l); } catch { /* */ } }
  apply(lang: string, strings: Record<string, string>, enabled: string[]) {
    if (isLang(lang)) this.lang.set(lang);
    this.strings.set(strings || {});
    this.enabled.set(enabled.filter(isLang));
    document.documentElement.lang = this.lang(); document.documentElement.dir = this.lang() === 'ar' ? 'rtl' : 'ltr';
  }
  t(key: string, vars?: Record<string, string | number>): string {
    let s = this.strings()[key] ?? '';
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    return s;
  }
  money(amount: number, currency: string) {
    try { return new Intl.NumberFormat(this.lang(), { style: 'currency', currency, maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount); }
    catch { return `${amount} ${currency}`; }
  }
}

@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform { private i = inject(I18n); transform(key: string, vars?: Record<string, string | number>): string { return this.i.t(key, vars); } }
