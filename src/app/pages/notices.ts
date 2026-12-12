import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';
import { NOTICE_STARTERS } from '../shared/starters';

const LANGS = ['es', 'ru', 'en', 'zh', 'ar', 'hi', 'bn'];
const KINDS = ['maintenance', 'incident', 'info'];
const CHANNELS = ['push', 'telegram', 'whatsapp', 'email', 'happ', 'portal'];
const ICON: Record<string, string> = { maintenance: '🛠', incident: '⚠️', info: 'ℹ️', resolved: '✅' };
const blank = () => ({ kind: 'maintenance', title: {} as any, text: {} as any, audience: { mode: 'active', panel_ids: [] as string[], plan_ids: [] as string[], countries: '', client_ids: [] as string[], only_active: true },
  channels: [...CHANNELS], chat_mode: 'preferred', starts_at: '', ends_at: '', when: 'now', send_at: '' });

@Component({
  selector: 'app-notices',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <h1 class="text-2xl grow">{{ 'nt.title' | t }}</h1>
      <button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button>
      @if (canCreate) { <button class="btn btn-primary btn-sm" (click)="openNew()">+ {{ 'nt.new' | t }}</button> }
    </div>
    <p class="text-sm opacity-70 mb-4">{{ 'nt.hint' | t }}</p>

    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th>{{ 'nt.kind' | t }}</th><th>{{ 'nt.message' | t }}</th><th>{{ 'nt.audience' | t }}</th><th>{{ 'common.status' | t }}</th><th>{{ 'nt.reached' | t }}</th></tr></thead>
        <tbody>
          @for (n of list(); track n.id) {
            <tr class="hover cursor-pointer" (click)="open(n.id)">
              <td class="whitespace-nowrap">{{ icon(n.kind) }} {{ 'nt.k.' + n.kind | t }}</td>
              <td class="max-w-md"><div class="font-medium truncate">{{ first(n.title) }}</div><div class="text-xs opacity-70 truncate">{{ first(n.text) }}</div></td>
              <td class="text-xs">{{ 'nt.m.' + n.audience?.mode | t }}</td>
              <td class="whitespace-nowrap text-xs"><span class="badge badge-sm" [class.badge-success]="n.state === 'sent'" [class.badge-info]="n.state === 'scheduled'">{{ 'nt.s.' + n.state | t }}</span>
                @if (n.sent_at) { <div class="opacity-60">{{ i18n.date(n.sent_at) }}</div> }
                @else if (n.send_at) { <div class="opacity-60">⏰ {{ i18n.date(n.send_at) }}</div> }
                @if (active(n)) { <span class="badge badge-warning badge-xs">{{ 'nt.live' | t }}</span> }</td>
              <td class="text-xs">@if (n.stats) { 👥 {{ n.stats.clients }} · 🔔 {{ n.stats.push?.sent || 0 }} }</td>
            </tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (d(); as x) {
      <div class="modal modal-open" (click)="d.set(null)"><div class="modal-box max-w-2xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg">{{ icon(x.notice.kind) }} {{ first(x.notice.title) || ('nt.k.' + x.notice.kind | t) }}</h3>
        <p class="whitespace-pre-line text-sm my-2">{{ first(x.notice.text) }}</p>
        <dl class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          <dt class="opacity-60">{{ 'common.status' | t }}</dt><dd>{{ 'nt.s.' + x.notice.state | t }}@if (x.notice.sent_at) { · {{ i18n.date(x.notice.sent_at) }} }</dd>
          @if (x.notice.starts_at || x.notice.ends_at) { <dt class="opacity-60">{{ 'nt.window' | t }}</dt><dd>{{ x.notice.starts_at ? i18n.date(x.notice.starts_at) : '…' }} → {{ x.notice.ends_at ? i18n.date(x.notice.ends_at) : '…' }}</dd> }
          <dt class="opacity-60">{{ 'nt.audience' | t }}</dt><dd>{{ 'nt.m.' + x.notice.audience.mode | t }}@if (x.notice.recipients) { · 👥 {{ x.notice.recipients }} }</dd>
          <dt class="opacity-60">{{ 'nt.channels' | t }}</dt><dd>@for (c of x.notice.channels; track c) { <span class="badge badge-sm me-1">{{ 'nt.c.' + c | t }}</span> }</dd>
          @if (x.notice.stats?.push) { <dt class="opacity-60">🔔 Push</dt><dd>{{ x.notice.stats.push.sent }} ✓ · {{ x.notice.stats.push.failed }} ✕</dd> }
          @for (ch of chans(x.delivery); track ch) { <dt class="opacity-60">{{ 'nt.c.' + ch | t }}</dt><dd>{{ x.delivery[ch].sent || 0 }} ✓ · {{ x.delivery[ch].pending || 0 }} ⏳ · {{ x.delivery[ch].failed || 0 }} ✕</dd> }
          @if (x.notice.resolved_by) { <dt class="opacity-60">✅</dt><dd>{{ 'nt.resolvedDone' | t }}</dd> }
        </dl>
        @if (prev(); as p) { <div class="alert mt-3 text-sm">👥 {{ p.clients }} · Telegram {{ p.by_channel.telegram }} · WhatsApp {{ p.by_channel.whatsapp }} · {{ 'nt.c.email' | t }} {{ p.by_channel.email }} · Push {{ p.by_channel.push }}@if (p.unreachable) { · ⚠️ {{ p.unreachable }} {{ 'nt.unreachable' | t }} }</div> }
        <div class="modal-action flex-wrap">
          <button class="btn" (click)="d.set(null)">{{ 'common.close' | t }}</button>
          @if (canEdit && (x.notice.state === 'draft' || x.notice.state === 'scheduled')) {
            @if (canDelete) { <button class="btn btn-ghost text-error" (click)="remove(x.notice)">{{ 'common.delete' | t }}</button> }
            <button class="btn" (click)="preview(x.notice)">👁 {{ 'nt.preview' | t }}</button>
            <button class="btn btn-primary" (click)="send(x.notice)">📣 {{ 'nt.sendNow' | t }}</button>
          }
          @if (canEdit && x.notice.state === 'sent' && x.notice.kind !== 'resolved' && !x.notice.resolved_by) {
            <button class="btn" (click)="cancel(x.notice)">{{ 'nt.hide' | t }}</button>
            <button class="btn btn-success" (click)="resolve(x.notice)">✅ {{ 'nt.resolve' | t }}</button>
          }
        </div>
      </div></div>
    }

    @if (f(); as x) {
      <div class="modal modal-open" (click)="f.set(null)"><div class="modal-box max-w-3xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ 'nt.new' | t }}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="form-control"><span class="label-text">{{ 'nt.kind' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="x.kind" (ngModelChange)="kindChanged(x)">@for (k of kinds; track k) { <option [value]="k">{{ icon(k) }} {{ 'nt.k.' + k | t }}</option> }</select></label>
          <div></div>
          <div class="sm:col-span-2">
            <div role="tablist" class="tabs tabs-bordered mb-2">@for (l of langs; track l) { <a role="tab" class="tab" [class.tab-active]="lang() === l" (click)="lang.set(l)">{{ l.toUpperCase() }}@if (x.text[l]) { ✓ } </a> }</div>
            <input class="input input-bordered w-full mb-2" maxlength="120" [placeholder]="'nt.titlePh' | t" [(ngModel)]="x.title[lang()]" />
            <textarea class="textarea textarea-bordered w-full h-28" maxlength="1500" [placeholder]="'nt.textPh' | t" [(ngModel)]="x.text[lang()]"></textarea>
            <div class="text-xs opacity-60">{{ 'nt.langHint' | t }} · Happ: {{ ((x.title[lang()] || '') + ': ' + (x.text[lang()] || '')).length }}/200</div>
          </div>
          <label class="form-control"><span class="label-text">{{ 'nt.start' | t }}</span><input type="datetime-local" class="input input-bordered" [(ngModel)]="x.starts_at" /></label>
          <label class="form-control"><span class="label-text">{{ 'nt.end' | t }}</span><input type="datetime-local" class="input input-bordered" [(ngModel)]="x.ends_at" /></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'nt.audience' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="x.audience.mode" (ngModelChange)="loadRefs()">@for (m of modes; track m) { <option [value]="m">{{ 'nt.m.' + m | t }}</option> }</select></label>
          @if (x.audience.mode === 'servers') { <div class="sm:col-span-2 flex flex-wrap gap-3">@for (p of panels(); track p.id) { <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="x.audience.panel_ids.includes(p.id)" (change)="tog(x.audience.panel_ids, p.id)" /><span class="label-text">{{ p.name || p.id }}</span></label> }</div> }
          @if (x.audience.mode === 'plans') { <div class="sm:col-span-2 flex flex-wrap gap-3">@for (p of plans(); track p.id) { <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="x.audience.plan_ids.includes(p.id)" (change)="tog(x.audience.plan_ids, p.id)" /><span class="label-text">{{ nm(p.names) || p.id }}</span></label> }</div> }
          @if (x.audience.mode === 'countries') { <input class="input input-bordered sm:col-span-2 uppercase" placeholder="RU, PE" [(ngModel)]="x.audience.countries" /> }
          @if (x.audience.mode === 'clients') {
            <div class="sm:col-span-2"><input class="input input-bordered input-sm w-full mb-1" [placeholder]="'common.search' | t" [ngModel]="cq()" (ngModelChange)="cq.set($event)" />
              <div class="max-h-40 overflow-y-auto border border-base-300 rounded-box p-2">@for (c of clientsShown(); track c.id) { <label class="label cursor-pointer justify-start gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="x.audience.client_ids.includes(c.id)" (change)="tog(x.audience.client_ids, c.id)" /><span class="label-text text-sm">{{ c.name }} <span class="opacity-60">{{ c.email || c.telegram_username || '' }}</span></span></label> }</div>
              <div class="text-xs opacity-60">{{ x.audience.client_ids.length }} ✓</div></div>
          }
          @if (x.audience.mode === 'servers' || x.audience.mode === 'plans' || x.audience.mode === 'countries') { <label class="label cursor-pointer justify-start gap-2 sm:col-span-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="x.audience.only_active" /><span class="label-text">{{ 'nt.onlyActive' | t }}</span></label> }
          <div class="sm:col-span-2"><div class="label-text mb-1">{{ 'nt.channels' | t }}</div>
            <div class="flex flex-wrap gap-x-4 gap-y-1">@for (c of channels; track c) { <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="x.channels.includes(c)" (change)="tog(x.channels, c)" /><span class="label-text">{{ 'nt.c.' + c | t }}</span></label> }</div>
            <select class="select select-bordered select-sm mt-2" [(ngModel)]="x.chat_mode"><option value="preferred">{{ 'nt.chatPreferred' | t }}</option><option value="all">{{ 'nt.chatAll' | t }}</option></select></div>
          <div class="sm:col-span-2 flex flex-wrap gap-3 items-center">
            <label class="label cursor-pointer gap-2 py-0"><input type="radio" class="radio radio-sm" name="when" value="now" [(ngModel)]="x.when" /><span class="label-text">{{ 'nt.sendNow' | t }}</span></label>
            <label class="label cursor-pointer gap-2 py-0"><input type="radio" class="radio radio-sm" name="when" value="later" [(ngModel)]="x.when" /><span class="label-text">{{ 'nt.schedule' | t }}</span></label>
            @if (x.when === 'later') { <input type="datetime-local" class="input input-bordered input-sm" [(ngModel)]="x.send_at" /> }
            <label class="label cursor-pointer gap-2 py-0"><input type="radio" class="radio radio-sm" name="when" value="draft" [(ngModel)]="x.when" /><span class="label-text">{{ 'nt.draft' | t }}</span></label>
          </div>
        </div>
        <div class="modal-action"><button class="btn" (click)="f.set(null)">{{ 'common.cancel' | t }}</button>
          <button class="btn btn-primary" [disabled]="!hasText(x)" (click)="save(x)">{{ (x.when === 'now' ? 'nt.sendNow' : x.when === 'later' ? 'nt.schedule' : 'common.save') | t }}</button></div>
      </div></div>
    }`,
})
export class Notices implements OnInit {
  private api = inject(Api); private act = inject(Act); auth = inject(Auth); i18n = inject(I18n);
  canCreate = this.auth.can('campaigns', 'create'); canEdit = this.auth.can('campaigns', 'update'); canDelete = this.auth.can('campaigns', 'delete');
  langs = LANGS; kinds = KINDS; channels = CHANNELS; modes = ['active', 'all', 'servers', 'plans', 'countries', 'clients'];
  list = signal<any[]>([]); d = signal<any>(null); f = signal<any>(null); prev = signal<any>(null); lang = signal('es');
  panels = signal<any[]>([]); plans = signal<any[]>([]); clients = signal<any[]>([]); cq = signal('');
  clientsShown = computed(() => { const q = this.cq().trim().toLowerCase(); return this.clients().filter((c) => !q || [c.name, c.email, c.telegram_username, c.whatsapp].some((v) => String(v || '').toLowerCase().includes(q))).slice(0, 200); });
  icon = (k: string) => ICON[k] || '';
  first = (m: any) => (m && (m[this.i18n.lang()] || m.es || m.en || m[Object.keys(m)[0]])) || '';
  nm = (o: any) => (o && (o[this.i18n.lang()] || o.es || o.en || o[Object.keys(o)[0]])) || '';
  chans = (d: any) => Object.keys(d || {});
  active = (n: any) => n.state === 'sent' && n.kind !== 'resolved' && !n.resolved_by && (n.ends_at ? new Date(n.ends_at).getTime() : new Date(n.sent_at).getTime() + 864e5) > Date.now();
  hasText = (x: any) => Object.values(x.text || {}).some((v: any) => String(v || '').trim());
  tog(arr: string[], v: string) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }

  async ngOnInit() { await this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/notices')); if (r) this.list.set(r.notices); }
  async open(id: string) { this.prev.set(null); const r = await this.act.run(() => this.api.get(`/api/notices/${id}`)); if (r) this.d.set(r); }
  // Nuevo aviso: empieza con el texto de inicio de su tipo (es, en, ru). Si se cambia el tipo sin haber tocado el
  // texto, se pone el del tipo nuevo.
  openNew() { this.lang.set(this.i18n.lang() in { es: 1, ru: 1, en: 1 } ? this.i18n.lang() : 'es'); const x = blank(); this.fillStarter(x, x.kind); this.f.set(x); }
  private fillStarter(x: any, kind: string) {
    const st = NOTICE_STARTERS[kind] || {};
    x.title = Object.fromEntries(Object.entries(st).map(([l, v]) => [l, v.title])); x.text = Object.fromEntries(Object.entries(st).map(([l, v]) => [l, v.text]));
    x._starter = kind;
  }
  kindChanged(x: any) {
    const prev = NOTICE_STARTERS[x._starter] || {};
    const untouched = x._starter && Object.entries(prev).every(([l, v]) => (x.text[l] || '') === v.text && (x.title[l] || '') === v.title);
    if (untouched || !this.hasText(x)) this.fillStarter(x, x.kind);
  }
  async loadRefs() {
    const m = this.f()?.audience.mode;
    if (m === 'servers' && !this.panels().length) { const r = await this.api.get('/api/panels').catch(() => null); if (r) this.panels.set(r.panels); }
    if (m === 'plans' && !this.plans().length) { const r = await this.api.get('/api/plans').catch(() => null); if (r) this.plans.set(r.plans); }
    if (m === 'clients' && !this.clients().length) { const r = await this.api.get('/api/clients').catch(() => null); if (r) this.clients.set(r.clients); }
  }
  async save(x: any) {
    const iso = (v: string) => (v ? new Date(v).toISOString() : null);
    const body = { kind: x.kind, title: x.title, text: x.text, channels: x.channels, chat_mode: x.chat_mode, starts_at: iso(x.starts_at), ends_at: iso(x.ends_at),
      audience: { ...x.audience, countries: String(x.audience.countries || '').split(/[\s,;]+/).filter(Boolean) } };
    if (x.when === 'now' && !confirm(this.i18n.t('nt.confirmSend'))) return;
    const r = await this.act.run(async () => {
      const c = await this.api.post('/api/notices', body);
      if (x.when === 'draft') return c;
      return this.api.post(`/api/notices/${c.notice.id}/send`, x.when === 'later' ? { send_at: iso(x.send_at) } : {});
    }, 'common.saved');
    if (r) { this.f.set(null); await this.load(); this.d.set(r); }
  }
  async preview(n: any) { const r = await this.act.run(() => this.api.get(`/api/notices/${n.id}/preview`)); if (r) this.prev.set(r); }
  async send(n: any) { if (!confirm(this.i18n.t('nt.confirmSend'))) return; const r = await this.act.run(() => this.api.post(`/api/notices/${n.id}/send`, {}), 'common.saved'); if (r) { this.d.set(r); await this.load(); } }
  async cancel(n: any) { if (!confirm(this.i18n.t('common.confirm'))) return; const r = await this.act.run(() => this.api.post(`/api/notices/${n.id}/cancel`, {}), 'common.saved'); if (r) { this.d.set(r); await this.load(); } }
  async resolve(n: any) { if (!confirm(this.i18n.t('nt.resolveAsk'))) return; const r = await this.act.run(() => this.api.post(`/api/notices/${n.id}/resolve`, {}), 'common.saved'); if (r) { this.d.set(r); await this.load(); } }
  async remove(n: any) { if (!confirm(this.i18n.t('common.confirm'))) return; const r = await this.act.run(() => this.api.delete(`/api/notices/${n.id}`), 'common.saved'); if (r) { this.d.set(null); await this.load(); } }
}
