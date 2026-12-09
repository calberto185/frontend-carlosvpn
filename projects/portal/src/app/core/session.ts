import { applyTheme } from './theme';
import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Api } from './api';
import { I18n } from './i18n';

// Datos de la cuenta del cliente (nombre, marca, enlaces) y salida.
@Injectable({ providedIn: 'root' })
export class Session {
  private api = inject(Api); private router = inject(Router); private i18n = inject(I18n);
  me = signal<any>(null);
  info = signal<{ brand: string; slogan?: string; theme?: any; logo_url?: string | null; favicon_url?: string | null; support_url: string; bot_url: string; signup?: { email: boolean; telegram: boolean } }>({ brand: '', support_url: '', bot_url: '' });
  async loadInfo() {
    try {
      const i: any = await this.api.get('/api/portal/info');
      this.info.set(i);
      if (i.theme && i.theme.primary) applyTheme(i.theme, i.theme.font_stack, i.theme.font_url); // el tema de la tienda
      // Marca del proyecto (panel → Marca): título de la pestaña e ícono web.
      if (i.brand) document.title = i.brand;
      if (i.favicon_url) {
        let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
        if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link); }
        link.href = i.favicon_url; link.removeAttribute('type');
      }
    } catch { /* opcional */ }
  }
  async load(): Promise<boolean> {
    try { const m = await this.api.get('/api/portal/me'); this.me.set(m); this.i18n.adopt(m.client.lang); return true; }
    catch { this.me.set(null); return false; }
  }
  async logout(all = false) {
    try { await this.api.post(all ? '/api/portal/logout-all' : '/api/portal/logout'); } catch { /* igual se sale */ }
    this.me.set(null); this.router.navigateByUrl('/entrar');
  }
}

// Tienda pública del mismo dominio (mivpn.carlosvm.me → vpnshop.carlosvm.me; el respaldo igual).
export const shopUrl = () => { const h = location.hostname.split('.'); return h.length >= 3 ? `${location.protocol}//vpnshop.${h.slice(1).join('.')}` : '/'; };
// A dónde volver tras entrar o registrarse (solo rutas internas: nunca otra web).
export const safeNext = (n: string | null | undefined) => (n && n.startsWith('/') && !n.startsWith('//') && !n.startsWith('/\\') ? n : '/');

export const sessionGuard: CanActivateFn = async (_route, state) => {
  const s = inject(Session); const router = inject(Router);
  if (!(s.me() || (await s.load()))) return router.createUrlTree(['/entrar'], { queryParams: state.url && state.url !== '/' ? { next: state.url } : {} });
  if (s.me()?.must_change) return router.parseUrl('/clave'); // clave temporal: primero cambiarla
  return s.me()?.contacts_complete === false ? router.parseUrl('/completar') : true; // faltan correo, Telegram o WhatsApp
};
// /completar: solo con sesión y si de verdad le faltan datos.
export const contactsGuard: CanActivateFn = async () => {
  const s = inject(Session); const router = inject(Router);
  if (!(s.me() || (await s.load()))) return router.parseUrl('/entrar');
  if (s.me()?.must_change) return router.parseUrl('/clave');
  return s.me()?.contacts_complete === false ? true : router.parseUrl('/');
};
// /clave: solo con sesión y si de verdad tiene que cambiarla.
export const mustChangeGuard: CanActivateFn = async () => {
  const s = inject(Session); const router = inject(Router);
  if (!(s.me() || (await s.load()))) return router.parseUrl('/entrar');
  return s.me()?.must_change ? true : router.parseUrl('/');
};
