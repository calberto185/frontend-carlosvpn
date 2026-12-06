import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { I18n, TPipe } from '../core/i18n';
import { md } from '../core/md';

// Términos, privacidad y reembolsos (/legal/terms, /legal/privacy, /legal/refunds), en el idioma elegido.
@Component({
  selector: 'shop-legal',
  imports: [RouterLink, TPipe],
  template: `
    <div class="max-w-3xl mx-auto px-4 py-8">
      <a routerLink="/" class="link link-hover text-sm">← {{ 'footer.legalBack' | t }}</a>
      @if (html()) {
        <article class="legal mt-4" [innerHTML]="html()"></article>
      } @else if (failed()) { <div class="alert alert-error mt-4">{{ 'common.error' | t }}</div> }
      @else { <div class="skeleton h-64 w-full mt-4"></div> }
    </div>`,
  styles: [`.legal ::ng-deep h2{font-size:1.6rem;font-weight:800;margin:.2rem 0 1rem}.legal ::ng-deep h3{font-size:1.15rem;font-weight:700;margin:1.4rem 0 .5rem}
    .legal ::ng-deep p{margin:.5rem 0;line-height:1.6}.legal ::ng-deep ul{list-style:disc;padding-inline-start:1.4rem;margin:.5rem 0}.legal ::ng-deep li{margin:.3rem 0;line-height:1.55}`],
})
export class Legal {
  private http = inject(HttpClient); private route = inject(ActivatedRoute); private i18n = inject(I18n);
  html = signal(''); failed = signal(false);
  private kind = signal('terms');
  constructor() {
    this.route.paramMap.subscribe((p) => this.kind.set(p.get('kind') || 'terms'));
    effect(() => { const k = this.kind(), l = this.i18n.lang(); this.load(k, l); });
  }
  private async load(kind: string, lang: string) {
    this.failed.set(false);
    try { const r: any = await firstValueFrom(this.http.get(`/api/shop/legal/${encodeURIComponent(kind)}`, { params: { lang } })); this.html.set(md(r.body)); window.scrollTo(0, 0); }
    catch { this.html.set(''); this.failed.set(true); }
  }
}
