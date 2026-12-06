import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Auth } from '../core/auth';
import { Attention } from '../core/attention';
import { Realtime } from '../core/realtime';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type NavItem = { path: string; key: string; label: string; exact?: boolean };
type NavGroup = { group: string; icon: string; children: NavItem[] };
const NAV: (NavItem | NavGroup)[] = [
  { path: '/', key: 'dashboard', label: 'nav.dashboard', exact: true },
  { path: '/inbox', key: 'messages', label: 'nav.messages' },
  { path: '/calendar', key: 'calendar', label: 'nav.calendar' },
  { path: '/reports', key: 'reports', label: 'nav.reports' },
  { path: '/finance', key: 'finance', label: 'nav.finance' },
  { path: '/clients', key: 'clients', label: 'nav.clients' },
  { path: '/subscriptions', key: 'subscriptions', label: 'nav.subscriptions' },
  { path: '/payments', key: 'payments', label: 'nav.payments' },
  { path: '/plans', key: 'settings/plans', label: 'nav.plans' },
  { path: '/payment-methods', key: 'settings/payment-methods', label: 'nav.methods' },
  { path: '/countries', key: 'settings/countries', label: 'nav.countries' },
  { path: '/servers', key: 'settings/servers', label: 'nav.panels' },
  { path: '/monitor', key: 'monitor', label: 'nav.monitor' },
  { path: '/notifications', key: 'notifications', label: 'nav.notifications' },
  { path: '/campaigns', key: 'campaigns', label: 'nav.campaigns' },
  { path: '/shop', key: 'settings/shop', label: 'nav.shop' },
  { path: '/legal', key: 'settings/legal', label: 'nav.legal' },
  // Medios de comunicación con clientes y admins: agrupados en un submenú.
  { group: 'nav.channels', icon: '💬', children: [
    { path: '/telegram', key: 'settings/telegram', label: 'nav.telegram' },
    { path: '/whatsapp', key: 'settings/whatsapp', label: 'nav.whatsapp' },
    { path: '/email', key: 'settings/email', label: 'nav.email' },
  ] },
  { path: '/settings', key: 'settings/general', label: 'nav.settings' },
  { path: '/activity', key: 'activity', label: 'nav.activity' },
  { path: '/api', key: 'apidocs', label: 'nav.api' },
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
            @for (n of items(); track $index) {
              @if (isGroup(n)) {
                <li><details [attr.open]="groupOpen(n) ? '' : null">
                  <summary>{{ n.icon }} {{ n.group | t }}</summary>
                  <ul>
                    @for (c of n.children; track c.path) { <li><a [routerLink]="c.path" routerLinkActive="active">{{ c.label | t }}</a></li> }
                  </ul>
                </details></li>
              } @else {
              <li><a [routerLink]="n.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!n.exact }">{{ n.label | t }}@if (n.path === '/payments' && attention.n() > 0) { <span class="badge badge-warning badge-sm ms-auto" [title]="'pay.attention' | t">{{ attention.n() }}</span> }@if (n.path === '/inbox' && attention.unread() > 0) { <span class="badge badge-error badge-sm ms-auto" [title]="'msg.unread' | t">{{ attention.unread() }}</span> }</a></li>
              }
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
  // Un grupo aparece si el rol puede ver al menos una de sus páginas (y solo con esas).
  items = computed(() => {
    this.auth.perms();
    const ok = (n: NavItem) => n.key === 'dashboard' || this.auth.can(n.key, 'view');
    return NAV.map((n) => ('group' in n ? { ...n, children: n.children.filter(ok) } : n)).filter((n: any) => ('group' in n ? n.children.length > 0 : ok(n))) as any[];
  });
  private url = signal('');
  isGroup = (n: any): n is NavGroup => 'group' in n;
  // El submenú se abre solo cuando estás en una de sus páginas.
  groupOpen = (g: NavGroup) => g.children.some((c) => this.url().startsWith(c.path));
  constructor() {
    const router = inject(Router);
    this.url.set(router.url);
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e: any) => this.url.set(e.urlAfterRedirects));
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
