import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../core/session';
import { Rt } from '../core/rt';
import { LangPicker, TPipe } from '../core/i18n';

const NAV = [
  { path: '/', label: 'nav.vpn', icon: '🛡', exact: true },
  { path: '/soporte', label: 'nav.support', icon: '💬' },
  { path: '/pagos', label: 'nav.payments', icon: '💳' },
  { path: '/cuenta', label: 'nav.account', icon: '👤' },
];

// Marco del área de clientes: cabecera con la marca, navegación (abajo en el móvil) y tiempo real.
@Component({
  selector: 'p-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TPipe, LangPicker],
  template: `
    <div class="min-h-screen bg-base-200 pb-20 md:pb-6">
      <header class="navbar bg-[#3b2f7a] text-white sticky top-0 z-30 shadow">
        <div class="max-w-3xl w-full mx-auto flex items-center gap-2 px-2">
          <span class="font-bold text-lg grow truncate flex items-center gap-2">@if (s.info().logo_url) { <img [src]="s.info().logo_url" alt="" class="h-7 max-w-10 object-contain" /> } @else { 🛡 } {{ s.me()?.brand || s.info().brand || ('app.title' | t) }}</span>
          <nav class="hidden md:flex gap-1">
            @for (n of nav; track n.path) { <a class="btn btn-ghost btn-sm text-white" [routerLink]="n.path" routerLinkActive="bg-white/20" [routerLinkActiveOptions]="{ exact: !!n.exact }">{{ n.icon }} {{ n.label | t }}</a> }
          </nav>
          <p-lang />
        </div>
      </header>
      <main class="max-w-3xl mx-auto p-3 md:p-6"><router-outlet /></main>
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
  ngOnInit() { this.rt.start(); if (!this.s.info().brand) this.s.loadInfo(); }
  ngOnDestroy() { this.rt.stop(); }
}
