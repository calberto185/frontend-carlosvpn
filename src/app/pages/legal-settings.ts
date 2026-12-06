import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { md } from '../shared/md';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type Kind = 'terms' | 'privacy' | 'refunds';

// Panel → Legal: Términos, Privacidad y Reembolsos por idioma (Markdown sencillo) con vista previa.
// Traen un texto de ejemplo; un idioma sin texto propio muestra el inglés en la tienda y el área de clientes.
@Component({
  selector: 'app-legal-settings',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">⚖️ {{ 'legal.title' | t }}</h1>
      @if (d(); as d) { <a class="btn btn-sm" [href]="d.shop_url + '/legal/' + kind()" target="_blank" rel="noopener">↗ {{ 'legal.open' | t }}</a> }
      @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!d() || busy()" (click)="save()">{{ 'common.save' | t }}</button> }
    </div>
    <div class="alert alert-warning text-sm mb-4">{{ 'legal.disclaimer' | t }}</div>
    @if (d(); as d) {
      <div role="tablist" class="tabs tabs-bordered mb-3">
        @for (k of kinds; track k) { <a role="tab" class="tab" [class.tab-active]="kind() === k" (click)="kind.set(k)">{{ 'legal.k.' + k | t }}</a> }
      </div>
      <div class="flex flex-wrap gap-1 mb-3">
        @for (l of langs; track l.code) {
          <button class="btn btn-xs" [class.btn-primary]="lang() === l.code" (click)="lang.set(l.code)">{{ l.label }} @if (isCustom(kind(), l.code)) { ✏️ }</button>
        }
      </div>
      <div class="text-xs opacity-70 mb-2">
        @if (isCustom(kind(), lang())) { {{ 'legal.custom' | t }} } @else if (d.defaults[kind()][lang()]) { {{ 'legal.example' | t }} } @else { {{ 'legal.fallback' | t }} }
        · {{ 'legal.vars' | t }}
      </div>
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="space-y-2">
          <textarea class="textarea textarea-bordered w-full font-mono text-xs h-[60vh]" [ngModel]="text()" (ngModelChange)="setText($event)" [disabled]="!canEdit"></textarea>
          @if (canEdit) { <button class="btn btn-xs btn-ghost" (click)="reset()">↺ {{ 'legal.reset' | t }}</button> }
        </div>
        <div class="card bg-base-100 shadow"><div class="card-body legal overflow-auto max-h-[64vh]" [innerHTML]="preview()"></div></div>
      </div>
    }
  `,
  styles: [`.legal ::ng-deep h2{font-size:1.4rem;font-weight:800;margin:0 0 .8rem}.legal ::ng-deep h3{font-size:1.05rem;font-weight:700;margin:1.1rem 0 .4rem}
    .legal ::ng-deep p{margin:.4rem 0;line-height:1.55}.legal ::ng-deep ul{list-style:disc;padding-inline-start:1.3rem}.legal ::ng-deep li{margin:.25rem 0}`],
})
export class LegalSettings implements OnInit {
  private api = inject(Api); private act = inject(Act); i18n = inject(I18n); auth = inject(Auth);
  canEdit = this.auth.can('settings/legal', 'update');
  kinds: Kind[] = ['terms', 'privacy', 'refunds']; langs = LANGS;
  d = signal<any>(null); busy = signal(false);
  kind = signal<Kind>('terms'); lang = signal('es');
  edits = signal<Record<string, Record<string, string>>>({}); // texto propio por documento e idioma ("" = el de ejemplo)
  def = (k: Kind, l: string) => this.d()?.defaults[k][l] || this.d()?.defaults[k].en || '';
  isCustom = (k: Kind, l: string) => !!this.edits()[k]?.[l];
  text = computed(() => this.edits()[this.kind()]?.[this.lang()] || this.def(this.kind(), this.lang()));
  preview = computed(() => md(this.text().replace(/\{brand\}/g, 'Carlos VPN').replace(/\{support\}/g, 'https://t.me/…').replace(/\{grace\}/g, '3').replace(/\{date\}/g, new Date().toISOString().slice(0, 10))));

  async ngOnInit() { this.lang.set(this.i18n.lang()); await this.load(); }
  private take(r: any) { this.d.set(r); this.edits.set(structuredClone(r.docs || {})); }
  async load() { const r = await this.act.run(() => this.api.get('/api/legal-admin')); if (r) this.take(r); }
  setText(v: string) {
    const k = this.kind(), l = this.lang(), e = { ...this.edits() }; e[k] = { ...(e[k] || {}) };
    e[k][l] = v.trim() === this.def(k, l).trim() ? '' : v; // igual al de ejemplo = no se guarda copia
    this.edits.set(e);
  }
  reset() { this.setText(this.def(this.kind(), this.lang())); }
  async save() {
    const docs: any = {};
    for (const k of this.kinds) { docs[k] = {}; for (const l of LANGS) docs[k][l.code] = this.edits()[k]?.[l.code] || ''; }
    this.busy.set(true);
    const r = await this.act.run(() => this.api.put('/api/legal-admin', { docs }), 'common.saved');
    this.busy.set(false);
    if (r) this.take(r);
  }
}
