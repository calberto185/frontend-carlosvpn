import { NgTemplateOutlet } from '@angular/common';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { BrandInfo } from '../core/brand';
import { Auth } from '../core/auth';
import { Attention } from '../core/attention';
import { Realtime } from '../core/realtime';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type NavItem = { path: string; key: string; label: string; icon: string; exact?: boolean };
type NavGroup = { group: string; icon: string; children: NavItem[] };
// Menú lateral por categorías. Lo del día a día va suelto arriba; el resto en secciones plegables.
const NAV: (NavItem | NavGroup)[] = [
  { path: '/', key: 'dashboard', label: 'nav.dashboard', icon: '🏠', exact: true },
  { path: '/inbox', key: 'messages', label: 'nav.messages', icon: '💬' },
  { path: '/panic', key: 'messages', label: 'nav.panic', icon: '🚨' },
  { path: '/calendar', key: 'calendar', label: 'nav.calendar', icon: '📅' },
  { group: 'nav.g.sales', icon: '🧑‍🤝‍🧑', children: [
    { path: '/clients', key: 'clients', label: 'nav.clients', icon: '👥' },
    { path: '/subscriptions', key: 'subscriptions', label: 'nav.subscriptions', icon: '🔑' },
    { path: '/usage', key: 'usage', label: 'nav.usage', icon: '📈' },
    { path: '/payments', key: 'payments', label: 'nav.payments', icon: '💳' },
    { path: '/notices', key: 'campaigns', label: 'nav.notices', icon: '🔔' },
    { path: '/campaigns', key: 'campaigns', label: 'nav.campaigns', icon: '📣' },
    { path: '/promotions', key: 'promotions', label: 'nav.promotions', icon: '🎟️' },
  ] },
  { group: 'nav.g.money', icon: '💰', children: [
    { path: '/finance', key: 'finance', label: 'nav.finance', icon: '💵' },
    { path: '/reports', key: 'reports', label: 'nav.reports', icon: '📊' },
  ] },
  { group: 'nav.g.catalog', icon: '🛍️', children: [
    { path: '/plans', key: 'settings/plans', label: 'nav.plans', icon: '📦' },
    { path: '/payment-methods', key: 'settings/payment-methods', label: 'nav.methods', icon: '🏦' },
    { path: '/gateways', key: 'settings/payment-methods', label: 'nav.gateways', icon: '⚡' },
    { path: '/countries', key: 'settings/countries', label: 'nav.countries', icon: '🌍' },
    { path: '/brand', key: 'settings/brand', label: 'nav.brand', icon: '🎨' },
    { path: '/messages', key: 'settings/brand', label: 'nav.msgDesign', icon: '✉️' },
    { path: '/apps', key: 'settings/apps', label: 'nav.apps', icon: '📲' },
    { path: '/shop', key: 'settings/shop', label: 'nav.shop', icon: '🛒' },
    { path: '/legal', key: 'settings/legal', label: 'nav.legal', icon: '📜' },
  ] },
  { group: 'nav.channels', icon: '📡', children: [
    { path: '/telegram', key: 'settings/telegram', label: 'nav.telegram', icon: '✈️' },
    { path: '/whatsapp', key: 'settings/whatsapp', label: 'nav.whatsapp', icon: '📱' },
    { path: '/email', key: 'settings/email', label: 'nav.email', icon: '✉️' },
    { path: '/notifications', key: 'notifications', label: 'nav.notifications', icon: '🔔' },
    { path: '/support-kit', key: 'messages', label: 'nav.supportKit', icon: '⚡' },
  ] },
  { group: 'nav.g.infra', icon: '🖥️', children: [
    { path: '/servers', key: 'settings/servers', label: 'nav.panels', icon: '🗄️' },
    { path: '/ip-rotation', key: 'settings/servers', label: 'nav.ipRotation', icon: '🔁' },
    { path: '/monitor', key: 'monitor', label: 'nav.monitor', icon: '🩺' },
  ] },
  { group: 'nav.g.system', icon: '⚙️', children: [
    { path: '/settings', key: 'settings/general', label: 'nav.settings', icon: '🔧' },
    { path: '/users', key: 'users', label: 'nav.users', icon: '👤' },
    { path: '/roles', key: 'roles', label: 'nav.roles', icon: '🛡️' },
    { path: '/activity', key: 'activity', label: 'nav.activity', icon: '🕓' },
    { path: '/api', key: 'apidocs', label: 'nav.api', icon: '🔌' },
  ] },
];
const OPEN = 'cvpn_nav_open';
const THEME = 'cvpn_theme';

// Estructura de drawer + navbar tomada del layout del frontend anterior (DaisyUI).
@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, NgTemplateOutlet],
  template: `
    <div class="drawer lg:drawer-open">
      <input id="sidebar" type="checkbox" class="drawer-toggle" />
      <div class="drawer-content flex min-h-screen flex-col bg-base-200">
        <header class="navbar bg-base-100/80 backdrop-blur border-b border-base-300 sticky top-0 z-30 gap-1 px-1 sm:px-2 min-w-0">
          <label for="sidebar" class="btn btn-ghost btn-square lg:hidden" aria-label="Menu">
            <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
          </label>
          <span class="badge badge-primary badge-outline hidden min-[400px]:inline-flex">{{ auth.user()?.role }}</span>
          <a class="text-sm opacity-70 hidden sm:inline ms-2 link link-hover" routerLink="/account" [title]="'account.title' | t">{{ auth.user()?.email }} @if (!auth.user()?.mfa_enabled) { <span class="badge badge-warning badge-xs" [title]="'mfa.off' | t">2FA</span> }</a>
          <a class="btn btn-ghost btn-sm btn-circle sm:hidden" routerLink="/account" aria-label="account">👤</a>
          <div class="ms-auto flex items-center gap-1 sm:gap-2 min-w-0">
            <button class="btn btn-ghost btn-sm btn-circle" (click)="toggleTheme()" aria-label="Theme">☾</button>
            <select class="select select-bordered select-sm w-24 sm:w-auto" [value]="i18n.lang()" (change)="auth.setLanguage($any($event.target).value)" [attr.aria-label]="'common.language' | t">
              @for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }
            </select>
            <button class="btn btn-sm px-2 sm:px-3" (click)="auth.logout()" [title]="'login.logout' | t"><span class="sm:hidden">🚪</span><span class="hidden sm:inline">{{ 'login.logout' | t }}</span></button>
          </div>
        </header>
        <main class="p-4 md:p-6 w-full max-w-7xl mx-auto">
          @if (mfaNudge()) {
            <div role="alert" class="alert alert-warning mb-4 flex flex-wrap">
              <span class="text-2xl">🔐</span>
              <div class="grow min-w-48"><div class="font-semibold">{{ 'mfa.nudgeTitle' | t }}</div><div class="text-sm">{{ 'mfa.nudgeText' | t }}</div></div>
              <div class="flex gap-2"><a class="btn btn-sm btn-primary" routerLink="/account" (click)="snoozeMfa()">{{ 'mfa.nudgeGo' | t }}</a>
                <button class="btn btn-sm btn-ghost" (click)="snoozeMfa()">{{ 'mfa.nudgeLater' | t }}</button></div>
            </div>
          }
          <router-outlet />
        </main>
      </div>
      <div class="drawer-side z-40">
        <label for="sidebar" class="drawer-overlay" aria-label="close"></label>
        <aside class="w-64 min-h-full bg-base-100 border-e border-base-300 p-3">
          <div class="flex items-center gap-2 px-3 py-3">
            @if (brand.b().logo_url) { <img [src]="brand.b().logo_url" alt="" class="h-8 max-w-12 object-contain" /> }
            <div class="min-w-0"><div class="text-xl font-extrabold text-primary truncate">{{ brand.b().name || ('app.name' | t) }}</div>
              @if (brand.b().slogan) { <div class="text-xs opacity-60 truncate">{{ brand.b().slogan }}</div> }</div>
          </div>
          <ul class="menu gap-0.5 w-full">
            @for (n of items(); track $index) {
              @if (isGroup(n)) {
                <li><details [open]="isOpen(n)" (toggle)="setOpen(n, $any($event.target).open)">
                  <summary class="font-medium"><span class="w-5 text-center">{{ n.icon }}</span>{{ n.group | t }}
                    @if (!isOpen(n) && groupBadge(n); as b) { <span class="badge badge-sm ms-auto" [class]="b.cls">{{ b.n }}</span> }</summary>
                  <ul>
                    @for (c of n.children; track c.path) { <li><a [routerLink]="c.path" routerLinkActive="active"><span class="w-5 text-center">{{ c.icon }}</span>{{ c.label | t }}<ng-container *ngTemplateOutlet="badge; context: { $implicit: c }" /></a></li> }
                  </ul>
                </details></li>
              } @else {
                <li><a [routerLink]="n.path" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: !!n.exact }"><span class="w-5 text-center">{{ n.icon }}</span>{{ n.label | t }}<ng-container *ngTemplateOutlet="badge; context: { $implicit: n }" /></a></li>
              }
            }
          </ul>
          <ng-template #badge let-n>
            @if (n.path === '/payments' && attention.n() > 0) { <span class="badge badge-warning badge-sm ms-auto" [title]="'pay.attention' | t">{{ attention.n() }}</span> }
            @if (n.path === '/inbox' && attention.unread() > 0) { <span class="badge badge-error badge-sm ms-auto" [title]="'msg.unread' | t">{{ attention.unread() }}</span> }
          </ng-template>
        </aside>
      </div>
    </div>`,
})
export class Shell implements OnInit, OnDestroy {
  auth = inject(Auth);
  brand = inject(BrandInfo);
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
  isGroup = (n: any): n is NavGroup => 'group' in n;
  // Secciones abiertas: las que el usuario dejó abiertas (se recuerda) más la de la página actual.
  private opened = signal<Set<string>>(new Set());
  isOpen = (g: NavGroup) => this.opened().has(g.group);
  setOpen(g: NavGroup, open: boolean) {
    if (open === this.isOpen(g)) return;
    const s = new Set(this.opened()); if (open) s.add(g.group); else s.delete(g.group); this.opened.set(s);
    try { localStorage.setItem(OPEN, JSON.stringify([...s])); } catch { /* sin almacenamiento */ }
  }
  private openCurrent(url: string) {
    const g = NAV.find((n) => 'group' in n && n.children.some((c) => url.startsWith(c.path))) as NavGroup | undefined;
    if (g && !this.isOpen(g)) this.setOpen(g, true);
  }
  // Con la sección cerrada, su encabezado muestra los avisos de dentro (pagos por revisar).
  groupBadge = (g: NavGroup) => (g.children.some((c) => c.path === '/payments') && this.attention.n() > 0 ? { n: this.attention.n(), cls: 'badge-warning' } : null);
  // Aviso para activar la verificación en dos pasos: al entrar, hasta que la active ("Más tarde" lo oculta en esta sesión del navegador).
  private url = signal('');
  private snoozed = signal((() => { try { return sessionStorage.getItem('cvpn_mfa_snooze') === '1'; } catch { return false; } })());
  mfaNudge = computed(() => { const u = this.auth.user(); return !!u && !u.mfa_enabled && !this.snoozed() && !this.url().startsWith('/account'); });
  snoozeMfa() { this.snoozed.set(true); try { sessionStorage.setItem('cvpn_mfa_snooze', '1'); } catch { /* sin almacenamiento */ } }
  constructor() {
    const router = inject(Router);
    this.url.set(router.url);
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e: any) => this.url.set(e.urlAfterRedirects));
    try { this.opened.set(new Set(JSON.parse(localStorage.getItem(OPEN) || '[]'))); } catch { /* sin almacenamiento */ }
    this.openCurrent(router.url);
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e: any) => this.openCurrent(e.urlAfterRedirects));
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
