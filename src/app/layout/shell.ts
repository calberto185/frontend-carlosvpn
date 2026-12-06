import { Component, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Auth } from '../core/auth';
import { Attention } from '../core/attention';
import { Realtime } from '../core/realtime';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

const NAV = [
  { path: '/', key: 'dashboard', label: 'nav.dashboard', exact: true },
  { path: '/inbox', key: 'messages', label: 'nav.messages' },
  { path: '/clients', key: 'clients', label: 'nav.clients' },
  { path: '/subscriptions', key: 'subscriptions', label: 'nav.subscriptions' },
  { path: '/payments', key: 'payments', label: 'nav.payments' },
  { path: '/plans', key: 'settings/plans', label: 'nav.plans' },
  { path: '/payment-methods', key: 'settings/payment-methods', label: 'nav.methods' },
  { path: '/countries', key: 'settings/countries', label: 'nav.countries' },
  { path: '/servers', key: 'settings/servers', label: 'nav.panels' },
  { path: '/notifications', key: 'notifications', label: 'nav.notifications' },
  { path: '/shop', key: 'settings/shop', label: 'nav.shop' },
  { path: '/telegram', key: 'settings/telegram', label: 'nav.telegram' },
  { path: '/whatsapp', key: 'settings/whatsapp', label: 'nav.whatsapp' },
  { path: '/email', key: 'settings/email', label: 'nav.email' },
  { path: '/settings', key: 'settings/general', label: 'nav.settings' },
  { path: '/activity', key: 'activity', label: 'nav.activity' },
  { path: '/roles', key: 'roles', label: 'nav.roles' },
  { path: '/users', key: 'users', label: 'nav.users' },
];
const THEME = 'cvpn_theme';

// Estructura de drawer + navbar tomada del layout del frontend anterior (DaisyUI).
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe],
  template: `
    <div class="drawer lg:drawer-open">
      <input id="sidebar" type="checkbox" class="drawer-toggle" />
      <div class="drawer-content flex min-h-screen flex-col bg-base-200">
        <header class="navbar bg-base-100/80 backdrop-blur border-b border-base-300 sticky top-0 z-30">
          <label for="sidebar" class="btn btn-ghost btn-square lg:hidden" aria-label="Menu">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
          </label>
          <span class="badge badge-primary badge-outline">{{ auth.user()?.role }}</span>
          <span class="text-sm opacity-70 hidden sm:inline ms-2">{{ auth.user()?.email }}</span>
          <div class="ms-auto flex items-center gap-2">
            <button class="btn btn-ghost btn-sm btn-circle" (click)="toggleTheme()" aria-label="Theme">☾</button>
            <select class="select select-bordered select-sm" [value]="i18n.lang()" (change)="auth.setLanguage($any($event.target).value)" [attr.aria-label]="'common.language' | t">
              @for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }
            </select>
            <button class="btn btn-sm" (click)="auth.logout()">{{ 'login.logout' | t }}</button>
          </div>
        </header>
        <main class="p-4 md:p-6 w-full max-w-7xl mx-auto"><router-outlet /></main>
      </div>
      <div class="drawer-side z-40">
        <label for="sidebar" class="drawer-overlay" aria-label="close"></label>
        <aside class="w-64 min-h-full bg-base-100 border-e border-base-300 p-3">
          <div class="text-xl font-extrabold text-primary px-3 py-3">{{ 'app.name' | t }}</div>
          <ul class="menu gap-1">
            @for (n of items(); track n.path) {
              <li><a [routerLink]="n.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!n.exact }">{{ n.label | t }}@if (n.path === '/payments' && attention.n() > 0) { <span class="badge badge-warning badge-sm ms-auto" [title]="'pay.attention' | t">{{ attention.n() }}</span> }@if (n.path === '/inbox' && attention.unread() > 0) { <span class="badge badge-error badge-sm ms-auto" [title]="'msg.unread' | t">{{ attention.unread() }}</span> }</a></li>
            }
          </ul>
        </aside>
      </div>
    </div>`,
})
export class Shell implements OnInit, OnDestroy {
  auth = inject(Auth);
  attention = inject(Attention);
  private rt = inject(Realtime);
  // Al entrar al panel se abre el canal en tiempo real; al salir (cerrar sesión) se cierra.
  ngOnInit() { this.rt.start(); this.attention.start(); }
  ngOnDestroy() { this.attention.stop(); this.rt.stop(); }
  i18n = inject(I18n);
  langs = LANGS;
  // Solo se muestran las secciones que el rol puede ver (el servidor lo vuelve a comprobar en cada llamada).
  items = computed(() => { this.auth.perms(); return NAV.filter((n) => n.key === 'dashboard' || this.auth.can(n.key, 'view')); });
  constructor() {
    let t: string | null = null;
    try { t = localStorage.getItem(THEME); } catch { /* sin almacenamiento */ }
    document.documentElement.setAttribute('data-theme', t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  }
  toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME, next); } catch { /* ignorar */ }
  }
}
