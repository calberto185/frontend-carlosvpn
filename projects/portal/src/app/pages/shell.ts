import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { Session } from '../core/session';
import { Rt } from '../core/rt';
import { LangPicker, TPipe } from '../core/i18n';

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
        <div class="max-w-3xl w-full mx-auto flex items-center gap-2 px-2">
          <span class="font-bold text-lg grow truncate flex items-center gap-2">@if (s.info().logo_url) { <img [src]="s.info().logo_url" alt="" class="h-7 max-w-10 object-contain" /> } @else { 🛡 } {{ s.me()?.brand || s.info().brand || ('app.title' | t) }}</span>
          <nav class="hidden md:flex gap-1">
            @for (n of nav; track n.path) { <a class="btn btn-ghost btn-sm text-white" [routerLink]="n.path" routerLinkActive="bg-white/20" [routerLinkActiveOptions]="{ exact: !!n.exact }">{{ n.icon }} {{ n.label | t }}</a> }
          </nav>
          <p-lang />
        </div>
      </header>
      <main class="max-w-3xl mx-auto p-3 md:p-6">
        @if (mfaNudge()) {
          <div role="alert" class="alert alert-warning mb-3 flex flex-wrap text-sm">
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
  ngOnInit() { this.rt.start(); if (!this.s.info().brand) this.s.loadInfo(); }
  ngOnDestroy() { this.rt.stop(); }
}
