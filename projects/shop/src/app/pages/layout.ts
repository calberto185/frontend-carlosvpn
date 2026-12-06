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
          @if (shop.config()?.portal_url; as p) { <a class="link link-hover" [href]="p">{{ 'nav.account' | t }}</a> }
          <a class="link link-hover" routerLink="/legal/terms">{{ 'footer.terms' | t }}</a>
          <a class="link link-hover" routerLink="/legal/privacy">{{ 'footer.privacy' | t }}</a>
          <a class="link link-hover" routerLink="/legal/refunds">{{ 'footer.refunds' | t }}</a>
        </div>
      </footer>
    </div>`,
})
export class Layout implements OnInit {
  shop = inject(Shop); i18n = inject(I18n); year = new Date().getFullYear();
  langs = () => LANGS.filter((l) => this.i18n.enabled().includes(l.code)); // solo los idiomas activos en el panel
  ngOnInit() { this.shop.init(); }
}
