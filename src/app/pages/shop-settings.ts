import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type Tab = 'look' | 'texts' | 'seo' | 'plans';
const GROUPS: { p: string; k: string }[] = [
  { p: 'hero.', k: 'shop.g.hero' }, { p: 'nav.', k: 'shop.g.nav' }, { p: 'plans.', k: 'shop.g.plans' }, { p: 'plan.', k: 'shop.g.plan' }, { p: 'dur.', k: 'shop.g.dur' },
  { p: 'feat.', k: 'shop.g.feat' }, { p: 'how.', k: 'shop.g.how' }, { p: 'cart.', k: 'shop.g.cart' }, { p: 'country.', k: 'shop.g.country' },
  { p: 'footer.', k: 'shop.g.footer' }, { p: 'meta.', k: 'shop.g.meta' }, { p: 'common.', k: 'shop.g.common' },
];

// Panel → Tienda: todo lo que se ve en la tienda pública (vpnshop): apariencia, idiomas y textos, SEO y planes.
@Component({
  selector: 'app-shop-settings',
  imports: [FormsModule, RouterLink, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">🛍️ {{ 'shop.title' | t }}</h1>
      @if (d(); as d) { <a class="btn btn-sm" [href]="d.shop_url" target="_blank" rel="noopener">↗ {{ 'shop.open' | t }}</a> }
      @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!d() || busy()" (click)="save()">{{ 'common.save' | t }}</button> }
    </div>
    <div role="tablist" class="tabs tabs-bordered mb-4 overflow-x-auto">
      @for (x of tabs; track x.k) { <a role="tab" class="tab whitespace-nowrap" [class.tab-active]="tab() === x.k" (click)="tab.set(x.k)">{{ x.l | t }}</a> }
    </div>

    @if (d(); as d) {
      @switch (tab()) {
        @case ('look') {
          <div class="grid gap-4 lg:grid-cols-2">
            <div class="card bg-base-100 shadow"><div class="card-body gap-3">
              <label class="form-control"><span class="label-text">{{ 'shop.brand' | t }}</span>
                <input class="input input-bordered" maxlength="60" [placeholder]="'shop.brandPh' | t" [(ngModel)]="s.brand" [disabled]="!canEdit" /></label>
              <div class="flex flex-wrap gap-4">
                <label class="form-control"><span class="label-text">{{ 'shop.mode' | t }}</span>
                  <select class="select select-bordered select-sm" [(ngModel)]="s.theme.mode" [disabled]="!canEdit"><option value="dark">{{ 'shop.dark' | t }}</option><option value="light">{{ 'shop.light' | t }}</option></select></label>
                <label class="form-control"><span class="label-text">{{ 'shop.radius' | t }}</span>
                  <select class="select select-bordered select-sm" [(ngModel)]="s.theme.radius" [disabled]="!canEdit">@for (r of d.radii; track r) { <option [value]="r">{{ 'shop.r.' + r | t }}</option> }</select></label>
                <label class="form-control"><span class="label-text">{{ 'shop.font' | t }}</span>
                  <select class="select select-bordered select-sm" [(ngModel)]="s.font" [disabled]="!canEdit">
                    @for (f of d.fonts; track f) { <option [value]="f">{{ 'shop.f.' + f | t }}</option> }
                    <option value="custom" [disabled]="!d.assets.font.url">{{ 'shop.f.custom' | t }}</option></select></label>
              </div>
              <div class="grid grid-cols-2 gap-3">
                @for (c of colors; track c) {
                  <label class="form-control"><span class="label-text">{{ 'shop.c.' + c | t }}</span>
                    <div class="join"><input type="color" class="join-item h-10 w-12 cursor-pointer" [(ngModel)]="s.theme[c]" [disabled]="!canEdit" />
                      <input class="input input-bordered input-sm join-item h-10 w-28 font-mono" maxlength="7" [(ngModel)]="s.theme[c]" [disabled]="!canEdit" /></div></label>
                }
              </div>
              <div class="font-semibold text-sm mt-2">💬 {{ 'shop.contact' | t }}</div>
              <label class="label cursor-pointer justify-start gap-2 py-0"><input type="checkbox" class="toggle toggle-sm toggle-success" [(ngModel)]="s.contact.whatsapp" [disabled]="!canEdit" /><span class="label-text">WhatsApp</span></label>
              <label class="label cursor-pointer justify-start gap-2 py-0"><input type="checkbox" class="toggle toggle-sm toggle-info" [(ngModel)]="s.contact.telegram" [disabled]="!canEdit" /><span class="label-text">Telegram</span></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'shop.contactEmail' | t }}</span><input type="email" class="input input-bordered input-sm" maxlength="120" placeholder="soporte@carlosvm.me" [(ngModel)]="s.contact.email" [disabled]="!canEdit" /></label>
              <p class="text-xs opacity-60">{{ 'shop.contactHelp' | t }}</p>
              <div class="font-semibold text-sm mt-2">{{ 'shop.sections' | t }}</div>
              @for (x of ['methods', 'features', 'how']; track x) {
                <label class="label cursor-pointer justify-start gap-2 py-0"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="s.sections[x]" [disabled]="!canEdit" /><span class="label-text">{{ 'shop.sec.' + x | t }}</span></label>
              }
            </div></div>

            <div class="space-y-4">
              <!-- Vista previa aproximada -->
              <div class="rounded-box overflow-hidden shadow border border-base-300" [attr.data-theme]="s.theme.mode">
                <div class="p-4 text-white" [style.background]="'linear-gradient(135deg,' + s.theme.hero_from + ',' + s.theme.hero_to + ')'" [style.font-family]="fontPreview()">
                  <div class="flex items-center gap-2 font-bold">@if (d.assets.logo.url) { <img [src]="d.assets.logo.url" alt="" class="h-7" /> } @else { 🔐 } {{ s.brand || 'VPN' }}</div>
                  <div class="text-xl font-extrabold mt-3">{{ text('hero.title') }}</div>
                  <div class="text-xs opacity-80">{{ text('hero.subtitle') }}</div>
                </div>
                <div class="p-4 bg-base-200 flex gap-3" [style.font-family]="fontPreview()">
                  <div class="bg-base-100 p-3 grow" [style.border-radius]="rad()[0]">
                    <div class="font-semibold">{{ text('dur.month1') }}</div>
                    <button class="btn btn-sm mt-2 border-0" [style.background]="s.theme.primary" [style.color]="ink(s.theme.primary)" [style.border-radius]="rad()[1]">{{ text('plan.add') }}</button>
                    <span class="badge ms-2 border-0" [style.background]="s.theme.accent" [style.color]="ink(s.theme.accent)">★</span>
                  </div>
                </div>
              </div>
              <div class="card bg-base-100 shadow"><div class="card-body gap-3">
                @for (k of ['logo', 'favicon', 'og', 'font']; track k) {
                  <div class="flex flex-wrap items-center gap-3">
                    <div class="w-40"><div class="font-medium text-sm">{{ 'shop.a.' + k | t }}</div><div class="text-xs opacity-60">{{ d.assets[k].types.join(', ').toUpperCase() }} · ≤ {{ d.assets[k].max_kb }} KB</div></div>
                    @if (d.assets[k].url) {
                      @if (k === 'font') { <span class="badge badge-success">✓</span> } @else { <img [src]="d.assets[k].url" alt="" class="h-10 max-w-32 object-contain bg-base-200 rounded p-1" /> }
                    } @else { <span class="text-xs opacity-50">—</span> }
                    <span class="grow"></span>
                    @if (canEdit) {
                      <label class="btn btn-xs">{{ 'shop.upload' | t }}<input type="file" class="hidden" [accept]="accept(k)" (change)="upload(k, $event)" /></label>
                      @if (d.assets[k].url) { <button class="btn btn-xs btn-ghost text-error" (click)="removeAsset(k)">{{ 'shop.remove' | t }}</button> }
                    }
                  </div>
                }
                <p class="text-xs opacity-60">{{ 'shop.assetsHint' | t }}</p>
              </div></div>
            </div>
          </div>
        }

        @case ('texts') {
          <div class="card bg-base-100 shadow mb-4"><div class="card-body gap-2">
            <div class="font-semibold">{{ 'shop.langs' | t }}</div>
            <div class="flex flex-wrap gap-4">
              @for (l of langs; track l.code) { <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="s.languages.enabled.includes(l.code)" (change)="toggleLang(l.code)" [disabled]="!canEdit" /><span class="label-text">{{ l.label }}</span></label> }
            </div>
            <label class="form-control w-60"><span class="label-text">{{ 'shop.defaultLang' | t }}</span>
              <select class="select select-bordered select-sm" [(ngModel)]="s.languages.default" [disabled]="!canEdit">@for (l of enabledLangs(); track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
            <p class="text-xs opacity-60">{{ 'shop.langsHint' | t }}</p>
          </div></div>
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <div class="font-semibold grow">{{ 'shop.textsTitle' | t }}</div>
              <select class="select select-bordered select-sm" [ngModel]="el()" (ngModelChange)="el.set($event)">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select>
              <input class="input input-bordered input-sm" [placeholder]="'common.search' | t" [ngModel]="q()" (ngModelChange)="q.set($event)" />
            </div>
            <p class="text-xs opacity-60">{{ 'shop.textsHint' | t }}</p>
            @for (g of groups(); track g.k) {
              <div class="font-semibold text-sm mt-2">{{ g.k | t }}</div>
              @for (k of g.keys; track k) {
                <div class="grid gap-1 md:grid-cols-[14rem_1fr_auto] items-center">
                  <span class="text-xs opacity-60 font-mono break-all">{{ k }}</span>
                  <input class="input input-bordered input-sm" maxlength="500" [placeholder]="d.defaults[el()][k]" [ngModel]="textOf(k)" (ngModelChange)="setText(k, $event)" [disabled]="!canEdit" [class.input-primary]="!!textOf(k)" />
                  @if (textOf(k) && canEdit) { <button class="btn btn-xs btn-ghost" [title]="'shop.reset' | t" (click)="setText(k, '')">↺</button> } @else { <span class="w-8"></span> }
                </div>
              }
            }
          </div></div>
        }

        @case ('seo') {
          <div class="grid gap-4 lg:grid-cols-2">
            <div class="card bg-base-100 shadow"><div class="card-body gap-3">
              <select class="select select-bordered select-sm w-48" [ngModel]="el()" (ngModelChange)="el.set($event)">@for (l of enabledLangs(); track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select>
              <label class="form-control"><span class="label-text">{{ 'shop.metaTitle' | t }} ({{ (s.meta.title[el()] || '').length }}/70)</span>
                <input class="input input-bordered" maxlength="70" [placeholder]="text('meta.title') + ' · ' + (s.brand || 'VPN')" [(ngModel)]="s.meta.title[el()]" [disabled]="!canEdit" /></label>
              <label class="form-control"><span class="label-text">{{ 'shop.metaDesc' | t }} ({{ (s.meta.description[el()] || '').length }}/300)</span>
                <textarea class="textarea textarea-bordered" rows="3" maxlength="300" [placeholder]="text('hero.subtitle')" [(ngModel)]="s.meta.description[el()]" [disabled]="!canEdit"></textarea></label>
              <label class="form-control"><span class="label-text">{{ 'shop.metaKeywords' | t }}</span>
                <input class="input input-bordered" maxlength="200" placeholder="vpn, ..." [(ngModel)]="s.meta.keywords[el()]" [disabled]="!canEdit" /></label>
              <label class="label cursor-pointer justify-start gap-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="s.meta.index" [disabled]="!canEdit" /><span class="label-text">{{ 'shop.index' | t }}</span></label>
              <p class="text-xs opacity-60">{{ 'shop.seoHint' | t }}</p>
            </div></div>
            <div class="space-y-4">
              <div class="card bg-base-100 shadow"><div class="card-body gap-1">
                <div class="text-xs opacity-60">Google</div>
                <div class="text-xs text-success truncate">{{ d.shop_url }}</div>
                <div class="text-lg link link-primary no-underline truncate">{{ s.meta.title[el()] || (text('meta.title') + ' · ' + (s.brand || 'VPN')) }}</div>
                <div class="text-sm opacity-80 line-clamp-2">{{ s.meta.description[el()] || text('hero.subtitle') }}</div>
              </div></div>
              <div class="card bg-base-100 shadow overflow-hidden">
                @if (d.assets.og.url || d.assets.logo.url) { <img [src]="d.assets.og.url || d.assets.logo.url" alt="" class="w-full max-h-48 object-cover bg-base-200" /> }
                <div class="card-body p-3 gap-0"><div class="text-xs opacity-60">Telegram / WhatsApp</div>
                  <div class="font-semibold">{{ s.meta.title[el()] || (text('meta.title') + ' · ' + (s.brand || 'VPN')) }}</div>
                  <div class="text-sm opacity-80 line-clamp-2">{{ s.meta.description[el()] || text('hero.subtitle') }}</div></div>
              </div>
            </div>
          </div>
        }

        @case ('plans') {
          <div class="flex flex-wrap items-center gap-2 mb-2">
            <p class="text-sm opacity-70 grow">{{ 'shop.plansHint' | t }}</p>
            <select class="select select-bordered select-sm" [ngModel]="el()" (ngModelChange)="el.set($event)">@for (l of enabledLangs(); track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select>
          </div>
          <div class="overflow-x-auto bg-base-100 rounded-box shadow"><table class="table table-sm">
            <thead><tr><th>{{ 'shop.p.plan' | t }}</th><th>{{ 'shop.p.show' | t }}</th><th>{{ 'shop.p.order' | t }}</th><th>{{ 'shop.p.badge' | t }} ({{ el() }})</th><th></th></tr></thead>
            <tbody>
              @for (p of d.plans; track p.id) {
                <tr>
                  <td><div class="font-medium">{{ p.names[el()] || p.names.es || p.id }}</div>
                    <div class="text-xs opacity-60">{{ p.price.amount }} {{ p.price.currency }} · {{ p.duration_days }} d @if (p.main) { · ★ }</div>
                    @if (!p.active || !p.visible) { <div class="text-xs text-warning">{{ 'shop.p.notPublic' | t }}</div> }
                    @else if (!p.country_prices) { <div class="text-xs opacity-60">{{ 'shop.p.basePrice' | t }}</div> }</td>
                  <td><input type="checkbox" class="toggle toggle-sm toggle-success" [checked]="!planConf(p.id).hidden" (change)="planConf(p.id).hidden = !planConf(p.id).hidden" [disabled]="!canEdit || !p.active || !p.visible" /></td>
                  <td><input type="number" class="input input-bordered input-sm w-20" [placeholder]="p.sort" [(ngModel)]="planConf(p.id).order" [disabled]="!canEdit" /></td>
                  <td><input class="input input-bordered input-sm w-40" maxlength="24" [placeholder]="p.main ? ('shop.p.popular' | t) : ''" [(ngModel)]="planConf(p.id).badge[el()]" [disabled]="!canEdit" /></td>
                  <td>@if (auth.can('settings/plans', 'update')) { <a class="btn btn-xs" routerLink="/plans" [queryParams]="{ edit: p.id }">✏️ {{ 'shop.p.edit' | t }}</a> }</td>
                </tr>
              }
            </tbody>
          </table></div>
        }
      }
    } @else { <div class="skeleton h-96 w-full"></div> }`,
})
export class ShopSettings implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  canEdit = this.auth.can('settings/shop', 'update');
  langs = LANGS; colors = ['primary', 'accent', 'hero_from', 'hero_to'];
  tabs: { k: Tab; l: string }[] = [{ k: 'look', l: 'shop.tabLook' }, { k: 'texts', l: 'shop.tabTexts' }, { k: 'seo', l: 'shop.tabSeo' }, { k: 'plans', l: 'shop.tabPlans' }];
  tab = signal<Tab>('look'); el = signal('es'); q = signal(''); busy = signal(false);
  d = signal<any>(null);
  s: any = null; // copia editable de los ajustes

  enabledLangs = () => LANGS.filter((l) => this.s?.languages.enabled.includes(l.code));
  groups = computed(() => {
    const d = this.d(); if (!d) return [];
    const q = this.q().trim().toLowerCase();
    const keys = Object.keys(d.defaults.es).filter((k) => !q || k.includes(q) || String(d.defaults[this.el()][k]).toLowerCase().includes(q) || String(this.s?.texts?.[this.el()]?.[k] || '').toLowerCase().includes(q));
    return GROUPS.map((g) => ({ k: g.k, keys: keys.filter((k) => k.startsWith(g.p)) })).filter((g) => g.keys.length);
  });
  rad = () => ({ none: ['0', '0'], sm: ['.25rem', '.25rem'], md: ['.5rem', '.5rem'], lg: ['1rem', '.5rem'], xl: ['1.5rem', '1rem'] } as Record<string, string[]>)[this.s?.theme.radius] || ['1rem', '.5rem'];
  fontPreview = () => ({ system: 'system-ui, sans-serif', modern: 'Inter, "Segoe UI", Roboto, Arial, sans-serif', rounded: 'ui-rounded, Nunito, system-ui, sans-serif', serif: 'ui-serif, Georgia, serif', mono: 'ui-monospace, Menlo, monospace', custom: 'system-ui, sans-serif' } as Record<string, string>)[this.s?.font] || 'system-ui';
  ink = (hex: string) => { const n = parseInt(String(hex).slice(1), 16) || 0; const y = (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; return y > 160 ? '#000' : '#fff'; };
  text = (k: string) => this.s?.texts?.[this.el()]?.[k] || this.d()?.defaults?.[this.el()]?.[k] || '';
  textOf = (k: string) => this.s?.texts?.[this.el()]?.[k] || '';
  setText(k: string, v: string) { const l = this.el(); this.s.texts[l] = { ...(this.s.texts[l] || {}) }; if (v) this.s.texts[l][k] = v; else delete this.s.texts[l][k]; }
  planConf(id: string) { const c = (this.s.plans[id] ||= { hidden: false, badge: {}, order: null }); c.badge ||= {}; return c; }
  accept = (k: string) => ({ logo: 'image/png,image/jpeg,image/webp', favicon: 'image/png,image/x-icon,.ico', og: 'image/png,image/jpeg', font: '.woff2,font/woff2' } as Record<string, string>)[k];
  toggleLang(l: string) {
    const en: string[] = this.s.languages.enabled;
    this.s.languages.enabled = en.includes(l) ? en.filter((x) => x !== l) : [...en, l];
    if (!this.s.languages.enabled.includes(this.s.languages.default)) this.s.languages.default = this.s.languages.enabled[0] || '';
  }

  async ngOnInit() { this.el.set(this.i18n.lang()); await this.load(); }
  private take(r: any) {
    this.d.set(r);
    const st = structuredClone(r.settings);
    for (const k of ['title', 'description', 'keywords']) st.meta[k] ||= {};
    st.texts ||= {}; st.plans ||= {}; st.contact ||= { whatsapp: true, telegram: true, email: '' };
    this.s = st;
  }
  async load() { const r = await this.act.run(() => this.api.get('/api/shop-admin')); if (r) this.take(r); }
  async save() {
    const s = this.s;
    const body = { brand: s.brand, theme: s.theme, font: s.font, languages: s.languages, texts: s.texts, meta: s.meta, sections: s.sections, contact: s.contact,
      plans: Object.fromEntries(Object.entries(s.plans).map(([id, p]: [string, any]) => [id, { hidden: !!p.hidden, badge: p.badge || {}, order: p.order === '' || p.order == null ? null : Number(p.order) }])) };
    this.busy.set(true);
    const r = await this.act.run(() => this.api.put('/api/shop-admin', body), 'common.saved');
    this.busy.set(false);
    if (r) this.take(r);
  }
  async upload(kind: string, ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!f) return;
    const r = await this.act.run(() => this.api.upload(`/api/shop-admin/assets/${kind}`, f), 'common.saved');
    if (r) { const keep = this.s; this.d.set(r); this.s = { ...keep, assets: r.settings.assets, font: r.settings.font }; }
  }
  async removeAsset(kind: string) {
    const r = await this.act.run(() => this.api.delete(`/api/shop-admin/assets/${kind}`), 'common.saved');
    if (r) { const keep = this.s; this.d.set(r); this.s = { ...keep, assets: r.settings.assets, font: r.settings.font }; }
  }
}
