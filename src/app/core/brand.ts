import { Injectable, signal } from '@angular/core';

export type BrandPublic = { name: string; slogan: string; logo_url: string | null; favicon_url: string | null };

// Marca del proyecto (panel → Marca): nombre y logo en el menú, título de la pestaña e ícono web.
@Injectable({ providedIn: 'root' })
export class BrandInfo {
  b = signal<BrandPublic>({ name: '', slogan: '', logo_url: null, favicon_url: null });
  constructor() { this.load(); }
  async load() {
    try {
      const r = await fetch('/api/brand', { credentials: 'same-origin' });
      if (!r.ok) return;
      const b = (await r.json()) as BrandPublic;
      this.b.set(b);
      if (b.name) document.title = `${b.name} · Panel`;
      let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
      if (b.favicon_url) { link.href = b.favicon_url; link.removeAttribute('type'); }
    } catch { /* sin red: se queda lo de fábrica */ }
  }
}
