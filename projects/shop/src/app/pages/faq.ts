import { Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { I18n, TPipe } from '../core/i18n';
import { Shop } from '../core/shop';

// Preguntas frecuentes (/faq), en el idioma elegido. Se editan en el panel → Respuestas rápidas y FAQ.
@Component({
  selector: 'shop-faq',
  imports: [RouterLink, TPipe],
  template: `
    <div class="max-w-3xl mx-auto px-4 py-8">
      <a routerLink="/" class="link link-hover text-sm">← {{ 'footer.legalBack' | t }}</a>
      <h1 class="text-3xl font-extrabold mt-4 mb-4">{{ 'footer.faq' | t }}</h1>
      @if (items(); as list) {
        @for (f of list; track f.id) {
          <div class="collapse collapse-plus bg-base-100 border border-base-300 mb-2">
            <input type="checkbox" [checked]="$first" />
            <div class="collapse-title font-semibold">{{ f.q }}</div>
            <div class="collapse-content"><p class="whitespace-pre-line leading-relaxed">{{ f.a }}</p></div>
          </div>
        } @empty { <p class="opacity-70">—</p> }
        @if (shop.config()?.wa_url || shop.config()?.bot_url) {
          <div class="flex flex-wrap gap-2 mt-6">
            @if (shop.config()?.bot_url; as u) { <a class="btn btn-sm" [href]="u" target="_blank" rel="noopener">✈️ {{ 'footer.bot' | t }}</a> }
            @if (shop.config()?.wa_url; as u) { <a class="btn btn-sm" [href]="u" target="_blank" rel="noopener">🟢 {{ 'footer.whatsapp' | t }}</a> }
          </div>
        }
      } @else if (failed()) { <div class="alert alert-error">{{ 'common.error' | t }}</div> }
      @else { <div class="skeleton h-64 w-full"></div> }
    </div>`,
})
export class Faq {
  private http = inject(HttpClient); private i18n = inject(I18n);
  shop = inject(Shop);
  items = signal<any[] | null>(null); failed = signal(false);
  constructor() { effect(() => { this.load(this.i18n.lang()); }); }
  private async load(lang: string) {
    this.failed.set(false);
    try { const r: any = await firstValueFrom(this.http.get('/api/shop/faq', { params: { lang } })); this.items.set(r.faq); }
    catch { this.items.set(null); this.failed.set(true); }
  }
}
