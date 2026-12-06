import { Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Shop } from '../core/shop';
import { I18n, LANGS, TPipe } from '../core/i18n';

// Cabecera (marca, idioma, carrito, Mi cuenta), contenido y pie.
@Component({
  selector: 's-layout',
  imports: [RouterOutlet, RouterLink, TPipe],
  template: `
    <div class="min-h-screen flex flex-col bg-base-200">
      <header class="hero-bg text-white">
        <div class="max-w-6xl mx-auto px-4 h-16 flex items-center gap-2">
          <a routerLink="/" class="text-xl font-bold grow truncate flex items-center gap-2">
            @if (shop.config()?.logo_url; as l) { <img [src]="l" alt="" class="h-9 w-auto max-w-40 object-contain" /> } @else { <span>🔐</span> }
            <span class="truncate">{{ shop.config()?.brand || '' }}</span></a>
          @if (langs().length > 1) {
            <select class="select select-ghost select-sm bg-transparent" aria-label="Language" (change)="shop.setLang($any($event.target).value)">
              @for (l of langs(); track l.code) { <option class="text-base-content" [value]="l.code" [selected]="l.code === i18n.lang()">{{ l.label }}</option> }</select>
          }
          @if (shop.config()?.portal_url; as p) { <a class="btn btn-ghost btn-sm hidden sm:inline-flex" [href]="p">{{ 'nav.account' | t }}</a> }
          <a routerLink="/carrito" class="btn btn-sm btn-ghost gap-1" [attr.aria-label]="'nav.cart' | t">🛒<span class="hidden sm:inline">{{ 'nav.cart' | t }}</span>@if (shop.cart()) { <span class="badge badge-warning badge-sm">1</span> }</a>
        </div>
      </header>
      <main class="grow"><router-outlet /></main>
      <footer class="bg-base-300 text-sm">
        <div class="max-w-6xl mx-auto px-4 py-6 flex flex-wrap gap-4 items-center">
          <span class="grow opacity-70">© {{ year }} {{ shop.config()?.brand || '' }}</span>
          @if (shop.config()?.support_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.support' | t }}</a> }
          @if (shop.config()?.bot_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.bot' | t }}</a> }
          @if (shop.config()?.wa_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.whatsapp' | t }}</a> }
          @if (shop.config()?.portal_url; as p) { <a class="link link-hover" [href]="p">{{ 'nav.account' | t }}</a> }
          <a class="link link-hover" routerLink="/faq">{{ 'footer.faq' | t }}</a>
          <a class="link link-hover" routerLink="/legal/terms">{{ 'footer.terms' | t }}</a>
          <a class="link link-hover" routerLink="/legal/privacy">{{ 'footer.privacy' | t }}</a>
          <a class="link link-hover" routerLink="/legal/refunds">{{ 'footer.refunds' | t }}</a>
        </div>
      </footer>
      @if (shop.config()?.wa_url; as u) {
        <a [href]="u" target="_blank" rel="noopener" class="btn btn-circle btn-lg fixed bottom-5 end-5 z-40 shadow-lg border-0 text-white" style="background:#25D366" [attr.aria-label]="'footer.whatsapp' | t" [title]="'footer.whatsapp' | t">
          <svg viewBox="0 0 32 32" class="w-7 h-7" fill="currentColor" aria-hidden="true"><path d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.7c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.7 10.7 0 1 1 16 26.7zm5.9-8c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.8 8.8 0 0 1-4.4-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3c.2.2 2.2 3.4 5.3 4.7 2 .9 2.8.9 3.8.8.6-.1 1.9-.8 2.2-1.5s.3-1.4.2-1.5-.3-.2-.6-.4z"/></svg>
        </a>
      }
    </div>`,
})
export class Layout implements OnInit {
  shop = inject(Shop); i18n = inject(I18n); year = new Date().getFullYear();
  langs = () => LANGS.filter((l) => this.i18n.enabled().includes(l.code)); // solo los idiomas activos en el panel
  ngOnInit() {
    try { const ref = new URLSearchParams(location.search).get('ref'); if (ref && /^[A-Za-z0-9_-]{4,16}$/.test(ref)) localStorage.setItem('cvpn_ref', ref.toUpperCase()); } catch { /* sin almacenamiento */ }
    this.shop.init();
  }
}
