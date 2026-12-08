import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Session } from '../core/session';
import { Rt } from '../core/rt';
import { LangPicker, TPipe } from '../core/i18n';
import { Api } from '../core/api';
import { Push } from '../core/push';

const NAV = [
  { path: '/', label: 'nav.vpn', icon: '🛡', exact: true },
  { path: '/soporte', label: 'nav.support', icon: '💬' },
  { path: '/pagos', label: 'nav.payments', icon: '💳' },
  { path: '/aplicaciones', label: 'nav.apps', icon: '📲' },
  { path: '/cuenta', label: 'nav.account', icon: '👤' },
];

// Marco del área de clientes: cabecera con la marca, navegación (abajo en el móvil) y tiempo real.
@Component({
  selector: 'p-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, LangPicker],
  template: `
    <div class="min-h-screen bg-base-200 pb-20 md:pb-6">
      <header class="navbar hero-bg text-white sticky top-0 z-30 shadow">
        <!-- Marca (se recorta si no cabe) · menú (solo íconos en pantallas medianas) · acciones fijas a la derecha -->
        <div class="max-w-5xl w-full mx-auto flex items-center gap-1 md:gap-2 px-1 md:px-2 min-w-0">
          <span class="font-bold text-lg flex-1 min-w-0 flex items-center gap-2"><span class="shrink-0">@if (s.info().logo_url) { <img [src]="s.info().logo_url" alt="" class="h-7 max-w-10 object-contain" /> } @else { 🛡 }</span><span class="truncate">{{ s.me()?.brand || s.info().brand || ('app.title' | t) }}</span></span>
          <nav class="hidden md:flex gap-1 shrink-0">
            @for (n of nav; track n.path) { <a class="btn btn-ghost btn-sm text-white px-2 lg:px-3" [routerLink]="n.path" routerLinkActive="bg-white/20" [routerLinkActiveOptions]="{ exact: !!n.exact }" [title]="n.label | t">{{ n.icon }}<span class="hidden lg:inline">{{ n.label | t }}</span></a> }
          </nav>
          <div class="flex items-center gap-1 shrink-0">
            <a class="btn btn-error btn-sm btn-square" routerLink="/falla" [attr.aria-label]="'pn.title' | t" [title]="'pn.title' | t">🚨</a>
            <a class="btn btn-ghost btn-sm btn-square text-white relative" routerLink="/avisos" [attr.aria-label]="'nt.title' | t" [title]="'nt.title' | t">🔔@if (live().length) { <span class="badge badge-warning badge-xs absolute -top-1 -right-1">{{ live().length }}</span> }</a>
            <p-lang />
          </div>
        </div>
      </header>
      <main class="max-w-3xl mx-auto p-3 md:p-6">
        @for (n of live(); track n.id) {
          <div role="alert" class="alert mb-3 text-sm flex items-start text-left" [class.alert-warning]="n.kind !== 'info'" [class.alert-info]="n.kind === 'info'">
            <div class="grow"><div class="font-semibold">{{ n.title }}</div><div class="whitespace-pre-line">{{ n.text }}</div>@if (n.win) { <div class="text-xs opacity-80 mt-1">{{ n.win }}</div> }</div>
            <button class="btn btn-xs btn-ghost" (click)="hide(n.id)" [attr.aria-label]="'common.close' | t">✕</button>
          </div>
        }
        @if (pushNudge()) {
          <div class="alert mb-3 text-sm flex flex-wrap items-start text-left">
            <span class="text-xl">🔔</span><div class="grow min-w-40">{{ 'nt.nudge' | t }}</div>
            <div class="flex gap-2"><a class="btn btn-sm btn-primary" routerLink="/avisos" (click)="pushLater()">{{ 'nt.pushOnBtn' | t }}</a><button class="btn btn-sm btn-ghost" (click)="pushLater()">{{ 'mfa.nudgeLater' | t }}</button></div>
          </div>
        }
        @if (mfaNudge()) {
          <div role="alert" class="alert alert-warning mb-3 flex flex-wrap items-start text-left text-sm">
            <span class="text-xl">🔐</span>
            <div class="grow min-w-40"><div class="font-semibold">{{ 'mfa.nudgeTitle' | t }}</div><div>{{ 'mfa.nudgeText' | t }}</div></div>
            <div class="flex gap-2"><a class="btn btn-sm btn-primary" routerLink="/cuenta" (click)="snooze()">{{ 'mfa.nudgeGo' | t }}</a>
              <button class="btn btn-sm btn-ghost" (click)="snooze()">{{ 'mfa.nudgeLater' | t }}</button></div>
          </div>
        }
        <router-outlet />
      </main>
      <footer class="max-w-3xl mx-auto px-3 md:px-6 pb-6 text-xs opacity-70 flex flex-wrap gap-3">
        <a class="link link-hover" routerLink="/legal/terms">{{ 'legal.terms' | t }}</a>
        <a class="link link-hover" routerLink="/legal/privacy">{{ 'legal.privacy' | t }}</a>
        <a class="link link-hover" routerLink="/legal/refunds">{{ 'legal.refunds' | t }}</a>
      </footer>
      <nav class="btm-nav md:hidden z-30 safe-bottom border-t border-base-300 bg-base-100">
        @for (n of nav; track n.path) {
          <a [routerLink]="n.path" routerLinkActive="active text-primary" [routerLinkActiveOptions]="{ exact: !!n.exact }"><span class="text-lg">{{ n.icon }}</span><span class="btm-nav-label text-xs">{{ n.label | t }}</span></a>
        }
      </nav>
    </div>`,
})
export class Shell implements OnInit, OnDestroy {
  s = inject(Session); private rt = inject(Rt);
  nav = NAV;
  // Aviso para activar la verificación en dos pasos (al entrar, hasta que la active; «Más tarde» lo oculta en esta sesión).
  private url = signal('');
  private snoozed = signal((() => { try { return sessionStorage.getItem('cvpn_mfa_snooze') === '1'; } catch { return false; } })());
  mfaNudge = computed(() => { const m = this.s.me(); return !!m && m.mfa && !m.mfa.enabled && !this.snoozed() && !this.url().startsWith('/cuenta'); });
  snooze() { this.snoozed.set(true); try { sessionStorage.setItem('cvpn_mfa_snooze', '1'); } catch { /* sin almacenamiento */ } }
  constructor() {
    const router = inject(Router);
    this.url.set(router.url);
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe((e: any) => this.url.set(e.urlAfterRedirects));
  }
  // Avisos de servicio activos (banner) y sugerencia de activar las notificaciones push.
  private api = inject(Api); push = inject(Push);
  private notices = signal<any[]>([]);
  private hidden = signal<string[]>((() => { try { return JSON.parse(localStorage.getItem('cvpn_nt_hidden') || '[]'); } catch { return []; } })());
  live = computed(() => this.notices().filter((n) => !this.hidden().includes(n.id)));
  private later = signal((() => { try { return Number(localStorage.getItem('cvpn_push_later') || 0) > Date.now(); } catch { return false; } })());
  pushNudge = computed(() => this.push.supported && !this.push.enabled() && !this.push.denied() && !this.later() && !this.url().startsWith('/avisos'));
  hide(id: string) { const h = [...this.hidden(), id].slice(-50); this.hidden.set(h); try { localStorage.setItem('cvpn_nt_hidden', JSON.stringify(h)); } catch { /* sin almacenamiento */ } }
  pushLater() { this.later.set(true); try { localStorage.setItem('cvpn_push_later', String(Date.now() + 7 * 864e5)); } catch { /* sin almacenamiento */ } }
  private timer: any;
  private async loadNotices() { const r = await this.api.get('/api/portal/notices').catch(() => null); if (r) this.notices.set(r.active || []); }
  private onVis = () => { if (!document.hidden) this.loadNotices(); };
  ngOnInit() {
    this.rt.start(); if (!this.s.info().brand) this.s.loadInfo();
    this.push.refresh(); this.loadNotices();
    this.timer = setInterval(() => this.loadNotices(), 5 * 60e3);
    document.addEventListener('visibilitychange', this.onVis);
  }
  ngOnDestroy() { this.rt.stop(); clearInterval(this.timer); document.removeEventListener('visibilitychange', this.onVis); }
}
