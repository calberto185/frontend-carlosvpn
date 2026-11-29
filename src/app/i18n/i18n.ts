import { Injectable, Pipe, PipeTransform, inject, signal } from '@angular/core';
import { es, Key } from './es';
import { en } from './en';
import { ru } from './ru';
import { zh } from './zh';
import { ar } from './ar';
import { hi } from './hi';
import { bn } from './bn';

export type Lang = 'es' | 'en' | 'ru' | 'zh' | 'ar' | 'hi' | 'bn';
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'es', label: 'Español' }, { code: 'en', label: 'English' }, { code: 'ru', label: 'Русский' }, { code: 'zh', label: '中文' },
  { code: 'ar', label: 'العربية' }, { code: 'hi', label: 'हिन्दी' }, { code: 'bn', label: 'বাংলা' },
];
const DICTS: Record<Lang, Record<string, string>> = { es, en, ru, zh, ar, hi, bn };
const RTL: Lang[] = ['ar'];
const STORE = 'cvpn_lang';
const isLang = (x: unknown): x is Lang => LANGS.some((l) => l.code === x);

@Injectable({ providedIn: 'root' })
export class I18n {
  readonly lang = signal<Lang>(this.initial());

  constructor() { this.apply(this.lang()); }

  private initial(): Lang {
    try { const s = localStorage.getItem(STORE); if (isLang(s)) return s; } catch { /* sin almacenamiento */ }
    const nav = (navigator.language || 'es').slice(0, 2).toLowerCase();
    return isLang(nav) ? nav : 'es';
  }

  private apply(l: Lang) {
    document.documentElement.lang = l;
    document.documentElement.dir = RTL.includes(l) ? 'rtl' : 'ltr';
  }

  set(l: string, persist = true) {
    if (!isLang(l)) return;
    this.lang.set(l); this.apply(l);
    if (persist) { try { localStorage.setItem(STORE, l); } catch { /* ignorar */ } }
  }

  /** Traduce una clave; si falta en el idioma actual cae a español, y si no existe devuelve la clave. */
  t(key: string): string { return DICTS[this.lang()][key] ?? (es as Record<string, string>)[key] ?? key; }
  date(v: string | Date | null | undefined): string { return v ? new Date(v).toLocaleString(this.lang()) : '—'; }
  day(v: string | Date | null | undefined): string { return v ? new Date(v).toLocaleDateString(this.lang()) : '—'; }
}

@Pipe({ name: 't', pure: false })
export class TPipe implements PipeTransform {
  private i = inject(I18n);
  transform(key: Key | string): string { return this.i.t(key); }
}
