import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
          @if (shop.config()?.support_url; as u) { @if (u !== shop.config()?.bot_url) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.support' | t }}</a> } }
          @if (shop.config()?.bot_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.bot' | t }}</a> }
          @if (shop.config()?.wa_url; as u) { <a class="link link-hover" [href]="u" target="_blank" rel="noopener">{{ 'footer.whatsapp' | t }}</a> }
          @if (shop.config()?.contact_email; as e) { <a class="link link-hover" [href]="'mailto:' + e">{{ 'footer.email' | t }}</a> }
          @if (shop.config()?.portal_url; as p) { <a class="link link-hover" [href]="p">{{ 'nav.account' | t }}</a> }
          <a class="link link-hover" routerLink="/faq">{{ 'footer.faq' | t }}</a>
          <a class="link link-hover" routerLink="/legal/terms">{{ 'footer.terms' | t }}</a>
          <a class="link link-hover" routerLink="/legal/privacy">{{ 'footer.privacy' | t }}</a>
          <a class="link link-hover" routerLink="/legal/refunds">{{ 'footer.refunds' | t }}</a>
        </div>
      </footer>
      <!-- Contacto: WhatsApp, Telegram y correo (se eligen en el panel → Tienda). Uno solo = botón directo; varios = menú. -->
      @if (contacts().length) {
        <div class="fixed bottom-5 end-5 z-40 flex flex-col items-end gap-3">
          @if (open() || contacts().length === 1) {
            @for (c of contacts(); track c.k) {
              <a [href]="c.url" target="_blank" rel="noopener" class="flex items-center gap-2 group" [attr.aria-label]="c.label | t" (click)="open.set(false)">
                @if (contacts().length > 1) { <span class="bg-base-100 text-base-content text-sm px-3 py-1 rounded-full shadow">{{ c.label | t }}</span> }
                <span class="btn btn-circle btn-lg shadow-lg border-0 text-white" [style.background]="c.color" [title]="c.label | t">
                  @switch (c.k) {
                    @case ('wa') { <svg viewBox="0 0 32 32" class="w-7 h-7" fill="currentColor" aria-hidden="true"><path d="M16 3a13 13 0 0 0-11.2 19.6L3 29l6.6-1.7A13 13 0 1 0 16 3zm0 23.7c-2 0-3.9-.5-5.6-1.5l-.4-.2-3.9 1 1-3.8-.3-.4A10.7 10.7 0 1 1 16 26.7zm5.9-8c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7 0a8.8 8.8 0 0 1-4.4-3.8c-.3-.6.3-.5.9-1.7.1-.2 0-.4 0-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6a1.2 1.2 0 0 0-.9.4 3.6 3.6 0 0 0-1.1 2.7 6.3 6.3 0 0 0 1.3 3.3c.2.2 2.2 3.4 5.3 4.7 2 .9 2.8.9 3.8.8.6-.1 1.9-.8 2.2-1.5s.3-1.4.2-1.5-.3-.2-.6-.4z"/></svg> }
                    @case ('tg') { <svg viewBox="0 0 24 24" class="w-7 h-7" fill="currentColor" aria-hidden="true"><path d="M21.9 4.3 18.7 19.4c-.2 1.1-.9 1.3-1.8.8l-4.9-3.6-2.4 2.3c-.3.3-.5.5-1 .5l.4-5 9.1-8.2c.4-.4-.1-.6-.6-.2L6.2 13 1.4 11.5c-1-.3-1.1-1 .2-1.5L20.5 2.7c.9-.3 1.7.2 1.4 1.6z"/></svg> }
                    @case ('mail') { <svg viewBox="0 0 24 24" class="w-6 h-6" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg> }
                  }
                </span>
              </a>
            }
          }
          @if (contacts().length > 1) {
            <button class="btn btn-circle btn-lg btn-primary shadow-lg" (click)="open.set(!open())" [attr.aria-label]="'footer.contact' | t" [attr.aria-expanded]="open()">
              @if (open()) { <span class="text-2xl leading-none">✕</span> } @else { <svg viewBox="0 0 24 24" class="w-7 h-7" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.8 7L4 20l1.1-4.6A8 8 0 1 1 21 12z"/></svg> }
            </button>
          }
        </div>
      }
    </div>`,
})
export class Layout implements OnInit {
  shop = inject(Shop); i18n = inject(I18n); year = new Date().getFullYear();
  open = signal(false);
  contacts = computed(() => {
    const c = this.shop.config(); if (!c) return [];
    return [
      c.wa_url ? { k: 'wa', url: c.wa_url, label: 'footer.whatsapp', color: '#25D366' } : null,
      c.bot_url ? { k: 'tg', url: c.bot_url, label: 'footer.bot', color: '#229ED9' } : null,
      c.contact_email ? { k: 'mail', url: `mailto:${c.contact_email}`, label: 'footer.email', color: '#64748b' } : null,
    ].filter(Boolean) as { k: string; url: string; label: string; color: string }[];
  });
  langs = () => LANGS.filter((l) => this.i18n.enabled().includes(l.code)); // solo los idiomas activos en el panel
  ngOnInit() {
    try { const ref = new URLSearchParams(location.search).get('ref'); if (ref && /^[A-Za-z0-9_-]{4,16}$/.test(ref)) localStorage.setItem('cvpn_ref', ref.toUpperCase()); } catch { /* sin almacenamiento */ }
    this.shop.init();
  }
}
