import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api } from './api';
import { I18n } from '../i18n/i18n';

export type Action = 'view' | 'create' | 'update' | 'delete';
export interface User { id: string; email: string; name: string; role: string; language?: string; mfa_enabled?: boolean; }
type Perms = Record<string, Partial<Record<Action, boolean>>>;

@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  private router = inject(Router);
  private i18n = inject(I18n);
  readonly user = signal<User | null>(null);
  readonly perms = signal<Perms>({});
  readonly isAdmin = computed(() => this.user()?.role === 'admin');
  private loaded: Promise<boolean> | null = null;
  private fresh = false; // inicio de sesión recién hecho (no una recarga)
  setMfa(on: boolean) { const u = this.user(); if (u) this.user.set({ ...u, mfa_enabled: on }); }

  /** Carga la sesión una sola vez; devuelve si hay un usuario con acceso al panel. */
  ensure(): Promise<boolean> {
    if (!this.loaded) this.loaded = this.fetchSession();
    return this.loaded;
  }
  private async fetchSession(): Promise<boolean> {
    try { const { user } = await this.api.get<{ user: User }>('/api/me'); await this.setUser(user); return true; }
    catch { this.user.set(null); return false; }
  }
  private async setUser(user: User) {
    this.user.set(user);
    if (this.fresh) { this.fresh = false; try { sessionStorage.removeItem('cvpn_mfa_snooze'); } catch { /* */ } }
    if (user.language) this.i18n.set(user.language, false);
    if (user.role === 'admin') { this.perms.set({}); return; }
    try { const { role } = await this.api.get<{ role: { routePermissions: Perms } }>(`/api/roles/${encodeURIComponent(user.role)}`); this.perms.set(role.routePermissions || {}); }
    catch { this.perms.set({}); }
  }

  /** Devuelve el ticket si la cuenta tiene verificación en dos pasos (falta el código de la app). */
  async login(email: string, password: string): Promise<string | null> {
    const r = await this.api.post<{ user?: User; mfa_required?: boolean; ticket?: string }>('/api/auth/login', { email, password });
    if (r.mfa_required && r.ticket) return r.ticket;
    this.loaded = Promise.resolve(true); this.fresh = true;
    await this.setUser(r.user!);
    return null;
  }
  async loginCode(ticket: string, code: string) {
    const r = await this.api.post<{ user: User }>('/api/auth/login/mfa', { ticket, code });
    this.loaded = Promise.resolve(true); this.fresh = true;
    await this.setUser(r.user);
  }
  async logout() {
    try { await this.api.post('/api/auth/logout'); } catch { /* ya expiró */ }
    this.user.set(null); this.perms.set({}); this.loaded = null;
    await this.router.navigateByUrl('/login');
  }
  /** El admin siempre puede; el resto según los permisos de su rol. Es solo para la interfaz: el servidor vuelve a comprobar. */
  can(key: string, action: Action = 'view'): boolean {
    const u = this.user();
    if (!u) return false;
    if (u.role === 'admin') return true;
    return !!this.perms()[key]?.[action];
  }
  async setLanguage(l: string) {
    this.i18n.set(l);
    if (this.user()) { try { await this.api.patch('/api/me', { language: l }); } catch { /* es solo preferencia */ } }
  }
}
