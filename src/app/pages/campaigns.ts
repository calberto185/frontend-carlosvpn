import { RichEditor } from '../shared/rich-editor';
import { CAMPAIGN_STARTERS } from '../shared/starters';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

const BADGE: Record<string, string> = { draft: 'badge-ghost', scheduled: 'badge-info', sending: 'badge-warning', sent: 'badge-success', cancelled: 'badge-error' };

// Panel → Campañas: mensajes promocionales a un grupo de clientes por Telegram, WhatsApp y correo.
@Component({
  selector: 'app-campaigns',
  imports: [FormsModule, TPipe, RichEditor],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">📣 {{ 'camp.title' | t }}</h1>
      @if (canCreate) { <button class="btn btn-primary btn-sm" (click)="newCampaign()">+ {{ 'camp.new' | t }}</button> }
    </div>
    <div class="grid gap-4 xl:grid-cols-3">
      <div class="card bg-base-100 shadow"><div class="card-body p-3 gap-1">
        @for (c of list(); track c.id) {
          <button class="text-left p-2 rounded-box hover:bg-base-200 flex flex-col gap-1" [class.bg-base-200]="sel()?.id === c.id" (click)="open(c)">
            <div class="flex items-center gap-2"><span class="font-medium grow truncate">{{ c.name }}</span><span class="badge badge-sm" [class]="badge(c.state)">{{ 'camp.st.' + c.state | t }}</span></div>
            <div class="text-xs opacity-60">{{ when(c.sent_at || c.scheduled_at || c.createdAt) }}@if (c.delivery) { · ✅ {{ c.delivery.sent }} · ⏳ {{ c.delivery.pending }} · ❌ {{ c.delivery.failed + c.delivery.expired }} }</div>
          </button>
        } @empty { <div class="text-sm opacity-60 p-2">{{ 'camp.none' | t }}</div> }
      </div></div>

      @if (f) {
        <div class="xl:col-span-2 space-y-4">
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <input class="input input-bordered grow font-semibold" maxlength="80" [(ngModel)]="f.name" [placeholder]="'camp.name' | t" [disabled]="!editable()" />
              @if (sel(); as c) { <span class="badge" [class]="badge(c.state)">{{ 'camp.st.' + c.state | t }}</span> }
            </div>
            @if (sel()?.delivery; as d) {
              <div class="stats stats-horizontal shadow-sm bg-base-200">
                <div class="stat py-2"><div class="stat-title">{{ 'camp.targets' | t }}</div><div class="stat-value text-xl">{{ sel().targets }}</div></div>
                <div class="stat py-2"><div class="stat-title">{{ 'camp.sent' | t }}</div><div class="stat-value text-xl text-success">{{ d.sent }}</div></div>
                <div class="stat py-2"><div class="stat-title">{{ 'camp.pending' | t }}</div><div class="stat-value text-xl">{{ d.pending }}</div></div>
                <div class="stat py-2"><div class="stat-title">{{ 'camp.failed' | t }}</div><div class="stat-value text-xl" [class.text-error]="d.failed + d.expired > 0">{{ d.failed + d.expired }}</div></div>
              </div>
            }

            <div class="font-semibold mt-1">👥 {{ 'camp.who' | t }}</div>
            <div class="grid gap-3 md:grid-cols-2">
              <label class="form-control"><span class="label-text">{{ 'camp.status' | t }}</span>
                <select class="select select-bordered select-sm" [(ngModel)]="f.segment.status" [disabled]="!editable()">@for (x of statuses; track x) { <option [value]="x">{{ 'camp.s.' + x | t }}</option> }</select></label>
              @if (f.segment.status === 'expired') {
                <label class="form-control"><span class="label-text">{{ 'camp.within' | t }}</span><input type="number" min="1" class="input input-bordered input-sm" [(ngModel)]="f.segment.expired_within_days" placeholder="30" [disabled]="!editable()" /></label>
              }
              <label class="form-control"><span class="label-text">{{ 'camp.countries' | t }}</span><input class="input input-bordered input-sm font-mono" [(ngModel)]="f.countries" placeholder="PE, RU" [disabled]="!editable()" /></label>
              <label class="form-control"><span class="label-text">{{ 'camp.sources' | t }}</span>
                <div class="flex flex-wrap gap-1">@for (x of sources; track x) { <button type="button" class="btn btn-xs" [class.btn-primary]="f.segment.sources.includes(x)" [disabled]="!editable()" (click)="toggle(f.segment.sources, x)">{{ x }}</button> }</div></label>
            </div>
            <div class="flex flex-wrap items-center gap-1"><span class="label-text me-2">{{ 'camp.langs' | t }}</span>
              @for (l of langs; track l.code) { <button type="button" class="btn btn-xs" [class.btn-primary]="f.segment.langs.includes(l.code)" [disabled]="!editable()" (click)="toggle(f.segment.langs, l.code)">{{ l.code.toUpperCase() }}</button> }
              <span class="text-xs opacity-60 ms-2">{{ 'camp.allIfEmpty' | t }}</span></div>

            <div class="font-semibold mt-2">📨 {{ 'camp.how' | t }}</div>
            <div class="flex flex-wrap gap-4 items-center">
              @for (ch of channels; track ch) { <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [checked]="f.channels.includes(ch)" [disabled]="!editable()" (change)="toggle(f.channels, ch)" /><span>{{ 'camp.ch.' + ch | t }}</span></label> }
              <select class="select select-bordered select-sm" [(ngModel)]="f.mode" [disabled]="!editable()"><option value="first">{{ 'camp.first' | t }}</option><option value="all">{{ 'camp.all' | t }}</option></select>
            </div>

            <div class="font-semibold mt-2">✍️ {{ 'camp.message' | t }}</div>
            <div class="flex flex-wrap items-center gap-1">
              @for (l of langs; track l.code) { <button type="button" class="btn btn-xs" [class.btn-primary]="ml() === l.code" (click)="ml.set(l.code)">{{ l.code.toUpperCase() }}@if (f.messages[l.code]?.text) { ✏️ }</button> }
              <span class="grow"></span>
              <label class="label gap-2 text-xs">{{ 'camp.default' | t }}<select class="select select-bordered select-xs" [(ngModel)]="f.default_lang" [disabled]="!editable()">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.code.toUpperCase() }}</option> }</select></label>
            </div>
            <input class="input input-bordered input-sm" maxlength="150" [ngModel]="msg().subject" (ngModelChange)="setMsg('subject', $event)" [placeholder]="'camp.subject' | t" [disabled]="!editable()" />
            @if (editable()) {
              <select class="select select-bordered select-sm w-fit" (change)="useStarter($any($event.target).value); $any($event.target).value = ''">
                <option value="">📄 {{ 'camp.starter' | t }}</option>@for (s of starters; track s.id) { <option [value]="s.id">{{ s.label }}</option> }
              </select>
            }
            <app-rich-editor [value]="msg().text" (valueChange)="setMsg('text', $event)" [vars]="['name', 'link']" [placeholder]="'camp.textPh' | t" [disabled]="!editable()" />
            <div class="text-xs opacity-70">{{ 'camp.textHelp' | t }}</div>
          </div></div>

          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <button class="btn btn-sm" [disabled]="!sel()" (click)="preview()">🔎 {{ 'camp.preview' | t }}</button>
              @if (editable()) {
                <button class="btn btn-sm" (click)="save()">💾 {{ 'camp.saveDraft' | t }}</button>
                <button class="btn btn-sm" [disabled]="!sel()" (click)="test()">🧪 {{ 'camp.test' | t }}</button>
              }
              <span class="grow"></span>
              @if (sel(); as c) {
                @if (canEdit && (c.state === 'sent' || c.state === 'scheduled') && (c.state === 'scheduled' || c.delivery?.pending)) { <button class="btn btn-sm btn-outline btn-error" (click)="cancel()">{{ 'camp.cancel' | t }}</button> }
                @if (canCreate) { <button class="btn btn-sm btn-ghost" (click)="duplicate()">⧉ {{ 'camp.duplicate' | t }}</button> }
                @if (canDelete && ['draft', 'scheduled', 'cancelled'].includes(c.state)) { <button class="btn btn-sm btn-ghost text-error" (click)="remove()">{{ 'common.delete' | t }}</button> }
              }
            </div>
            @if (pv(); as p) {
              <div class="rounded-box bg-base-200 p-3 text-sm space-y-1">
                <div class="text-lg font-semibold">{{ 'camp.reach' | t }}: {{ p.reachable }}</div>
                <div>✈️ {{ p.by_channel.telegram }} · 🟢 {{ p.by_channel.whatsapp }} · ✉️ {{ p.by_channel.email }}</div>
                <div class="opacity-70">{{ 'camp.optout' | t }}: {{ p.optout }} · {{ 'camp.unreachable' | t }}: {{ p.unreachable }}</div>
                @if (p.sample.length) { <div class="opacity-70 text-xs">{{ p.sample.map(nameOf).join(', ') }}@if (p.reachable > p.sample.length) { … } </div> }
                @if (p.by_channel.email > 250) { <div class="text-warning text-xs">⚠️ {{ 'camp.warnEmail' | t }}</div> }
                @if (p.by_channel.whatsapp > 50) { <div class="text-warning text-xs">⚠️ {{ 'camp.warnWa' | t }}</div> }
              </div>
            }
            @if (editable() && sel()) {
              <div class="flex flex-wrap items-end gap-2">
                <label class="form-control"><span class="label-text text-xs">{{ 'camp.schedule' | t }}</span><input type="datetime-local" class="input input-bordered input-sm" [(ngModel)]="when_" /></label>
                <button class="btn btn-sm" [disabled]="!when_" (click)="schedule()">🕒 {{ 'camp.doSchedule' | t }}</button>
                @if (sel().state === 'scheduled') { <button class="btn btn-sm btn-ghost" (click)="unschedule()">{{ 'camp.unschedule' | t }}</button> }
                <span class="grow"></span>
                <button class="btn btn-primary btn-sm" (click)="send()">🚀 {{ 'camp.sendNow' | t }}</button>
              </div>
            }
          </div></div>
        </div>
      }
    </div>
  `,
})
export class Campaigns implements OnInit, OnDestroy {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('campaigns', 'create'); canEdit = this.auth.can('campaigns', 'update'); canDelete = this.auth.can('campaigns', 'delete');
  langs = LANGS; channels = ['telegram', 'whatsapp', 'email']; statuses = ['all', 'active', 'expired', 'never', 'suspended']; sources = ['telegram', 'whatsapp', 'web', 'referido', 'directo', 'otro'];
  list = signal<any[]>([]); sel = signal<any>(null); pv = signal<any>(null); ml = signal('es');
  f: any = null; when_ = '';
  private timer: any;
  editable = () => !this.sel() ? this.canCreate : this.canEdit && ['draft', 'scheduled'].includes(this.sel().state);
  badge = (s: string) => BADGE[s] || 'badge-ghost';
  nameOf = (x: any) => x.name;
  msg = computed(() => { this.ml(); return (this.f && this.f.messages[this.ml()]) || { text: '', subject: '' }; });
  when = (v: any) => { if (!v) return ''; try { return new Intl.DateTimeFormat(this.i18n.lang(), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v)); } catch { return String(v); } };

  async ngOnInit() { await this.load(); this.timer = setInterval(() => this.refresh(), 15000); }
  ngOnDestroy() { clearInterval(this.timer); }
  async load() { const r: any = await this.act.run(() => this.api.get('/api/campaigns')); if (r) this.list.set(r.campaigns); }
  private async refresh() { // estadísticas de envío en vivo, sin tocar lo que se está editando
    try { const r: any = await this.api.get('/api/campaigns'); this.list.set(r.campaigns); const cur = this.sel(); if (cur) { const x = r.campaigns.find((c: any) => c.id === cur.id); if (x) this.sel.set(x); } } catch { /* reintenta */ }
  }
  private form(c: any) {
    this.f = { name: c.name, segment: { status: 'all', expired_within_days: null, langs: [], sources: [], registered_only: true, ...(c.segment || {}) }, countries: (c.segment?.countries || []).join(', '),
      channels: [...(c.channels || ['telegram', 'whatsapp', 'email'])], mode: c.mode || 'first', messages: structuredClone(c.messages || {}), default_lang: c.default_lang || 'es' };
    this.f.segment.langs = [...this.f.segment.langs]; this.f.segment.sources = [...this.f.segment.sources];
    this.ml.set(this.f.default_lang); this.pv.set(null); this.when_ = '';
  }
  // Nueva campaña: empieza con un texto de inicio (oferta) en español, inglés y ruso, para no partir en blanco.
  starters = CAMPAIGN_STARTERS;
  newCampaign() { this.sel.set(null); const st = CAMPAIGN_STARTERS[0]; this.form({ name: st.label.replace(/^\S+\s/, ''), messages: structuredClone(st.messages) }); }
  useStarter(id: string) {
    const st = CAMPAIGN_STARTERS.find((x) => x.id === id); if (!st) return;
    if (Object.values(this.f.messages || {}).some((m: any) => m && m.text) && !confirm(this.i18n.t('camp.starterQ'))) return;
    this.f.messages = structuredClone(st.messages); this.ml.set(this.f.default_lang in st.messages ? this.f.default_lang : 'es');
  }
  open(c: any) { this.sel.set(c); this.form(c); }
  toggle(arr: string[], x: string) { const i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); else arr.push(x); }
  setMsg(k: 'text' | 'subject', v: string) { const l = this.ml(); this.f.messages[l] = { text: '', subject: '', ...(this.f.messages[l] || {}), [k]: v }; this.ml.set(l); }
  private body() {
    const f = this.f, messages: any = {};
    for (const [l, m] of Object.entries(f.messages) as any) if (m && m.text && m.text.trim()) messages[l] = { text: m.text, subject: m.subject || '' };
    return { name: f.name, segment: { ...f.segment, countries: f.countries }, channels: f.channels, mode: f.mode, messages, default_lang: f.default_lang };
  }
  private async persist(): Promise<any> {
    const cur = this.sel();
    const r: any = await this.act.run(() => (cur ? this.api.put(`/api/campaigns/${cur.id}`, this.body()) : this.api.post('/api/campaigns', this.body())));
    if (r) { this.sel.set(r); await this.load(); }
    return r;
  }
  async save() { if (await this.persist()) this.act.run(async () => true, 'common.saved'); }
  async preview() {
    if (this.editable() && !(await this.persist())) return;
    const r = await this.act.run(() => this.api.post(`/api/campaigns/${this.sel().id}/preview`)); if (r) this.pv.set(r);
  }
  async test() {
    if (!(await this.persist())) return;
    const r: any = await this.act.run(() => this.api.post(`/api/campaigns/${this.sel().id}/test`));
    if (r) this.act.run(async () => true, r.queued ? 'camp.testSent' : 'camp.testNone');
  }
  async send() {
    if (!(await this.persist())) return;
    const p: any = await this.act.run(() => this.api.post(`/api/campaigns/${this.sel().id}/preview`)); if (!p) return;
    this.pv.set(p);
    if (!p.reachable) { alert(this.i18n.t('camp.nobody')); return; }
    if (!confirm(this.i18n.t('camp.confirmSend').replace('{n}', String(p.reachable)))) return;
    const r = await this.act.run(() => this.api.post(`/api/campaigns/${this.sel().id}/send`), 'camp.sending');
    if (r) { this.open(r); await this.load(); }
  }
  async schedule() {
    if (!(await this.persist())) return;
    const r = await this.act.run(() => this.api.put(`/api/campaigns/${this.sel().id}`, { scheduled_at: new Date(this.when_).toISOString() }), 'common.saved');
    if (r) { this.open(r); await this.load(); }
  }
  async unschedule() { const r = await this.act.run(() => this.api.put(`/api/campaigns/${this.sel().id}`, { scheduled_at: null }), 'common.saved'); if (r) { this.open(r); await this.load(); } }
  async cancel() { if (!confirm(this.i18n.t('common.confirm'))) return; const r = await this.act.run(() => this.api.post(`/api/campaigns/${this.sel().id}/cancel`), 'common.saved'); if (r) { this.open(r); await this.load(); } }
  async duplicate() { const r = await this.act.run(() => this.api.post(`/api/campaigns/${this.sel().id}/duplicate`)); if (r) { this.open(r); await this.load(); } }
  async remove() { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.delete(`/api/campaigns/${this.sel().id}`), 'common.saved')) { this.sel.set(null); this.f = null; await this.load(); } }
}
