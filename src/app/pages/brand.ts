import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { BrandInfo } from '../core/brand';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

// Panel → 🎨 Marca: nombre, eslogan, descripción, logo, ícono web, imagen para compartir y metadatos de TODO el proyecto
// (bots, correos, tienda, área de clientes, panel y nombre de la suscripción en las apps).
@Component({
  selector: 'app-brand',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <h1 class="text-2xl grow">🎨 {{ 'brand.title' | t }}</h1>
      @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!s || busy()" (click)="save()">{{ 'common.save' | t }}</button> }
    </div>
    <p class="text-sm opacity-70 mb-4">{{ 'brand.intro' | t }}</p>
    @if (d(); as d) {
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="space-y-4">
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="font-semibold">🏷️ {{ 'brand.identity' | t }}</div>
            <label class="form-control"><span class="label-text">{{ 'brand.name' | t }}</span>
              <input class="input input-bordered" maxlength="40" [placeholder]="d.env.name" [(ngModel)]="s.name" [disabled]="!canEdit" /></label>
            <label class="form-control"><span class="label-text">{{ 'brand.nameRu' | t }}</span>
              <input class="input input-bordered" maxlength="40" [placeholder]="s.name || d.env.name_ru" [(ngModel)]="s.name_ru" [disabled]="!canEdit" /></label>
            <p class="text-xs opacity-60">{{ 'brand.nameHint' | t }}</p>
            <div class="text-xs"><span class="opacity-60">{{ 'brand.subTitle' | t }}:</span> <span class="font-mono">{{ d.effective.sub_title }}</span></div>
          </div></div>

          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="flex items-center gap-2">
              <div class="font-semibold grow">💬 {{ 'brand.texts' | t }}</div>
              <select class="select select-bordered select-sm" [ngModel]="el()" (ngModelChange)="el.set($event)">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}{{ filled(l.code) ? ' ✓' : '' }}</option> }</select>
            </div>
            <label class="form-control"><span class="label-text">{{ 'brand.slogan' | t }} ({{ (s.slogan[el()] || '').length }}/120)</span>
              <input class="input input-bordered" maxlength="120" [placeholder]="'brand.sloganPh' | t" [(ngModel)]="s.slogan[el()]" [disabled]="!canEdit" /></label>
            <label class="form-control"><span class="label-text">{{ 'brand.description' | t }} ({{ (s.description[el()] || '').length }}/500)</span>
              <textarea class="textarea textarea-bordered" rows="4" maxlength="500" [placeholder]="'brand.descriptionPh' | t" [(ngModel)]="s.description[el()]" [disabled]="!canEdit"></textarea></label>
            <p class="text-xs opacity-60">{{ 'brand.textsHint' | t }}</p>
          </div></div>

          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="font-semibold">🔎 {{ 'brand.meta' | t }} ({{ langLabel() }})</div>
            <label class="form-control"><span class="label-text">{{ 'shop.metaTitle' | t }} ({{ (s.meta.title[el()] || '').length }}/70)</span>
              <input class="input input-bordered" maxlength="70" [placeholder]="nameFor() + ' — VPN'" [(ngModel)]="s.meta.title[el()]" [disabled]="!canEdit" /></label>
            <label class="form-control"><span class="label-text">{{ 'shop.metaDesc' | t }} ({{ (s.meta.description[el()] || '').length }}/300)</span>
              <textarea class="textarea textarea-bordered" rows="3" maxlength="300" [placeholder]="s.description[el()] || ''" [(ngModel)]="s.meta.description[el()]" [disabled]="!canEdit"></textarea></label>
            <label class="form-control"><span class="label-text">{{ 'shop.metaKeywords' | t }}</span>
              <input class="input input-bordered" maxlength="200" placeholder="vpn, ..." [(ngModel)]="s.meta.keywords[el()]" [disabled]="!canEdit" /></label>
            <p class="text-xs opacity-60">{{ 'brand.metaHint' | t }}</p>
          </div></div>
        </div>

        <div class="space-y-4">
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="font-semibold">🖼️ {{ 'brand.images' | t }}</div>
            @for (k of kinds; track k) {
              <div class="flex flex-wrap items-center gap-3">
                <div class="w-44"><div class="font-medium text-sm">{{ 'brand.a.' + k | t }}</div>
                  <div class="text-xs opacity-60">{{ d.assets[k].types.join(', ').toUpperCase() }} · ≤ {{ d.assets[k].max_kb }} KB</div>
                  <div class="text-xs opacity-60">{{ 'brand.a.' + k + 'Hint' | t }}</div></div>
                @if (d.assets[k].url) { <img [src]="d.assets[k].url" alt="" class="h-12 max-w-40 object-contain bg-base-200 rounded p-1" /> } @else { <span class="text-xs opacity-50">—</span> }
                <span class="grow"></span>
                @if (canEdit) {
                  <label class="btn btn-xs">{{ 'shop.upload' | t }}<input type="file" class="hidden" [accept]="accept[k]" (change)="upload(k, $event)" /></label>
                  @if (d.assets[k].url) { <button class="btn btn-xs btn-ghost text-error" (click)="removeAsset(k)">{{ 'shop.remove' | t }}</button> }
                }
              </div>
            }
          </div></div>

          <div class="card bg-base-100 shadow"><div class="card-body gap-2">
            <div class="font-semibold">👀 {{ 'brand.preview' | t }}</div>
            <div class="flex items-center gap-3 p-3 rounded-box bg-base-200">
              @if (d.assets.logo.url) { <img [src]="d.assets.logo.url" alt="" class="h-10" /> } @else { <span class="text-3xl">🛡</span> }
              <div><div class="font-extrabold text-lg">{{ nameFor() }}</div><div class="text-sm opacity-70">{{ s.slogan[el()] || '' }}</div></div>
            </div>
            <div class="flex items-center gap-2 p-2 rounded-t-lg bg-base-300 w-64 text-xs">
              @if (d.assets.favicon.url) { <img [src]="d.assets.favicon.url" alt="" class="h-4 w-4" /> } @else { <span>🌐</span> }
              <span class="truncate">{{ s.meta.title[el()] || nameFor() }}</span>
            </div>
            <div class="text-xs opacity-60 mt-2">Google</div>
            <div class="text-lg link link-primary no-underline truncate">{{ s.meta.title[el()] || (nameFor() + ' — VPN') }}</div>
            <div class="text-sm opacity-80 line-clamp-2">{{ s.meta.description[el()] || s.description[el()] || '' }}</div>
            <div class="rounded-box overflow-hidden border border-base-300 mt-2">
              @if (d.assets.og.url || d.assets.logo.url) { <img [src]="d.assets.og.url || d.assets.logo.url" alt="" class="w-full max-h-44 object-cover bg-base-200" /> }
              <div class="p-3"><div class="text-xs opacity-60">Telegram / WhatsApp</div>
                <div class="font-semibold">{{ s.meta.title[el()] || nameFor() }}</div>
                <div class="text-sm opacity-80 line-clamp-2">{{ s.meta.description[el()] || s.description[el()] || '' }}</div></div>
            </div>
          </div></div>

          <div class="alert text-sm"><span>💡 {{ 'brand.where' | t }}</span></div>
        </div>
      </div>
    } @else { <div class="skeleton h-96 w-full"></div> }`,
})
export class Brand implements OnInit {
  private api = inject(Api); private act = inject(Act); private info = inject(BrandInfo);
  auth = inject(Auth); i18n = inject(I18n);
  canEdit = this.auth.can('settings/brand', 'update');
  langs = LANGS; kinds = ['logo', 'favicon', 'og'];
  accept: Record<string, string> = { logo: 'image/png,image/jpeg,image/webp', favicon: 'image/png,image/x-icon,.ico', og: 'image/png,image/jpeg' };
  d = signal<any>(null); el = signal('es'); busy = signal(false);
  s: any = null;

  langLabel = () => LANGS.find((l) => l.code === this.el())?.label || this.el();
  nameFor = () => (this.el() === 'ru' ? this.s?.name_ru || this.s?.name || this.d()?.env.name_ru : this.s?.name || this.d()?.env.name) || 'VPN';
  filled = (l: string) => !!(this.s?.slogan?.[l] || this.s?.description?.[l]);

  async ngOnInit() { this.el.set(this.i18n.lang()); await this.load(); }
  private take(r: any) {
    this.d.set(r);
    const st = structuredClone(r.settings);
    st.slogan ||= {}; st.description ||= {}; st.meta ||= {};
    for (const k of ['title', 'description', 'keywords']) st.meta[k] ||= {};
    this.s = st;
  }
  async load() { const r = await this.act.run(() => this.api.get('/api/brand-admin')); if (r) this.take(r); }
  async save() {
    this.busy.set(true);
    const s = this.s;
    const r = await this.act.run(() => this.api.put('/api/brand-admin', { name: s.name, name_ru: s.name_ru, slogan: s.slogan, description: s.description, meta: s.meta }), 'common.saved');
    this.busy.set(false);
    if (r) { this.take(r); this.info.load(); }
  }
  async upload(kind: string, ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!f) return;
    const r = await this.act.run(() => this.api.upload(`/api/brand-admin/assets/${kind}`, f), 'common.saved');
    if (r) { this.d.set(r); this.info.load(); }
  }
  async removeAsset(kind: string) {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/brand-admin/assets/${kind}`), 'common.saved');
    if (r) { this.d.set(r); this.info.load(); }
  }
}
