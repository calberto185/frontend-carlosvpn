import { Component, OnInit, inject } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { Shop } from '../core/shop';
import { I18n, LangPicker, TPipe } from '../core/i18n';

// Cabecera (marca, idioma, carrito, Mi cuenta), contenido y pie.
@Component({
  selector: 's-layout',
  imports: [RouterOutlet, RouterLink, TPipe, LangPicker],
  template: `
    <div class="min-h-screen flex flex-col bg-base-200">
      <header class="hero-bg text-white">
        <div class="max-w-6xl mx-auto px-4 h-16 flex items-center gap-2">
          <a routerLink="/" class="text-xl font-bold grow truncate">🔐 {{ shop.info()?.brand || 'VPN' }}</a>
          <s-lang />
          @if (shop.info()?.portal_url; as p) { <a class="btn btn-ghost btn-sm hidden sm:inline-flex" [href]="p">{{ 'nav.account' | t }}</a> }
          <a routerLink="/carrito" class="btn btn-sm btn-ghost gap-1" [attr.aria-label]="'nav.cart' | t">🛒<span class="hidden sm:inline">{{ 'nav.cart' | t }}</span>@if (shop.cart()) { <span class="badge badge-warning badge-sm">1</span> }</a>
        </div>
      </header>
      <main class="grow"><router-outlet /></main>
      <footer class="bg-base-300 text-sm">
        <div class="max-w-6xl mx-auto px-4 py-6 flex flex-wrap gap-4 items-center">
          <span class="grow opacity-70">© {{ year }} {{ shop.info()?.brand || '' }}</span>
          @if (shop.info()?.support_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.support' | t }}</a> }
          @if (shop.info()?.bot_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.bot' | t }}</a> }
          @if (shop.info()?.portal_url; as p) { <a class="link link-hover" [href]="p">{{ 'nav.account' | t }}</a> }
        </div>
      </footer>
    </div>`,
})
export class Layout implements OnInit {
  shop = inject(Shop); i18n = inject(I18n); year = new Date().getFullYear();
  ngOnInit() { this.shop.init().then(() => { document.title = `${this.i18n.t('meta.title')} · ${this.shop.info()?.brand || ''}`; }); }
}
