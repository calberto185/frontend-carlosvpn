import { Component, Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';
import { STRINGS } from './strings';

export type Lang = 'es' | 'en' | 'ru' | 'zh' | 'ar' | 'hi' | 'bn';
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'ru', label: 'Русский' }, { code: 'en', label: 'English' }, { code: 'es', label: 'Español' }, { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' }, { code: 'hi', label: 'हिन्दी' }, { code: 'bn', label: 'বাংলা' },
];
const STORE = 'cvpn_portal_lang';
const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.code === x);

// Idioma del área de clientes: el elegido aquí > el de su cuenta > el del navegador > inglés.
@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(this.initial());
  private chosen = false;
  constructor() { this.apply(); }
  private initial(): Lang {
    try { const s = localStorage.getItem(STORE); if (isLang(s)) { this.chosen = true; return s; } } catch { /* sin almacenamiento */ }
    const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
    return isLang(nav) ? nav : 'en';
  }
  private apply() { document.documentElement.lang = this.lang(); document.documentElement.dir = this.lang() === 'ar' ? 'rtl' : 'ltr'; }
  set(l: string) { if (!isLang(l)) return; this.lang.set(l); this.chosen = true; try { localStorage.setItem(STORE, l); } catch { /* */ } this.apply(); }
  adopt(l: string) { if (!this.chosen && isLang(l)) { this.lang.set(l); this.apply(); } } // el de su cuenta, si no eligió otro aquí
  t(key: string): string { return STRINGS[this.lang()]?.[key] ?? STRINGS['en'][key] ?? key; }
  date(v: string | Date | null | undefined) { return v ? new Date(v).toLocaleString(this.lang(), { dateStyle: 'medium', timeStyle: 'short' }) : '—'; }
  day(v: string | null | undefined) { return v ? new Date(v).toLocaleDateString(this.lang(), { dateStyle: 'medium' }) : '—'; }
  time(v: string) { const d = new Date(v); return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString(this.lang(), { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString(this.lang(), { dateStyle: 'short', timeStyle: 'short' }); }
  rel(v: string) {
    const s = (new Date(v).getTime() - Date.now()) / 1000, a = Math.abs(s), f = new Intl.RelativeTimeFormat(this.lang(), { numeric: 'auto' });
    return a < 3600 ? f.format(Math.round(s / 60), 'minute') : a < 86400 ? f.format(Math.round(s / 3600), 'hour') : f.format(Math.round(s / 86400), 'day');
  }
}

@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform { private i = inject(I18n); transform(key: string): string { return this.i.t(key); } }

// Selector de idioma compacto (cabecera y pantallas de entrada).
@Component({
  selector: 'p-lang',
  template: `<select class="select select-ghost select-sm bg-transparent" aria-label="Language" (change)="i.set($any($event.target).value)">
    @for (l of langs; track l.code) { <option class="text-base-content" [value]="l.code" [selected]="l.code === i.lang()">{{ l.label }}</option> }</select>`,
})
export class LangPicker { i = inject(I18n); langs = LANGS; }
