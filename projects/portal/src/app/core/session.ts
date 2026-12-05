import { Injectable, inject, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Api } from './api';
import { I18n } from './i18n';

// Datos de la cuenta del cliente (nombre, marca, enlaces) y salida.
@Injectable({ providedIn: 'root' })
export class Session {
  private api = inject(Api); private router = inject(Router); private i18n = inject(I18n);
  me = signal<any>(null);
  info = signal<{ brand: string; support_url: string; bot_url: string }>({ brand: '', support_url: '', bot_url: '' });
  async loadInfo() { try { this.info.set(await this.api.get('/api/portal/info')); } catch { /* opcional */ } }
  async load(): Promise<boolean> {
    try { const m = await this.api.get('/api/portal/me'); this.me.set(m); this.i18n.adopt(m.client.lang); return true; }
    catch { this.me.set(null); return false; }
  }
  async logout(all = false) {
    try { await this.api.post(all ? '/api/portal/logout-all' : '/api/portal/logout'); } catch { /* igual se sale */ }
    this.me.set(null); this.router.navigateByUrl('/entrar');
  }
}

export const sessionGuard: CanActivateFn = async () => {
  const s = inject(Session); const router = inject(Router);
  if (s.me() || (await s.load())) return true;
  return router.parseUrl('/entrar');
};
