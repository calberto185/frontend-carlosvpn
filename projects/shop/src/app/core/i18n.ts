import { Component, Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';
import { STRINGS } from './strings';

export type Lang = 'es' | 'en' | 'ru' | 'zh' | 'ar' | 'hi' | 'bn';
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'ru', label: 'Русский' }, { code: 'en', label: 'English' }, { code: 'es', label: 'Español' }, { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' }, { code: 'hi', label: 'हिन्दी' }, { code: 'bn', label: 'বাংলা' },
];
const STORE = 'cvpn_shop_lang';
const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.code === x);

// Idioma de la tienda: el elegido aquí > el del navegador > inglés.
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(this.initial());
  constructor() { this.apply(); }
  private initial(): Lang {
    try { const s = localStorage.getItem(STORE); if (isLang(s)) return s; } catch { /* sin almacenamiento */ }
    for (const l of navigator.languages || [navigator.language || 'en']) { const c = String(l).slice(0, 2).toLowerCase(); if (isLang(c)) return c; }
    return 'en';
  }
  private apply() { document.documentElement.lang = this.lang(); document.documentElement.dir = this.lang() === 'ar' ? 'rtl' : 'ltr'; }
  set(l: string) { if (!isLang(l)) return; this.lang.set(l); try { localStorage.setItem(STORE, l); } catch { /* */ } this.apply(); }
  t(key: string, vars?: Record<string, string | number>): string {
    let s = STRINGS[this.lang()]?.[key] ?? STRINGS['en'][key] ?? key;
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

@Component({
  selector: 's-lang',
  template: `<select class="select select-ghost select-sm bg-transparent" aria-label="Language" (change)="i.set($any($event.target).value)">
    @for (l of langs; track l.code) { <option class="text-base-content" [value]="l.code" [selected]="l.code === i.lang()">{{ l.label }}</option> }</select>`,
})
export class LangPicker { i = inject(I18n); langs = LANGS; }
