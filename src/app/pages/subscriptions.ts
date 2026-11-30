import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-subscriptions',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">{{ 'subs.title' | t }}</h1>
      @if (auth.can('subscriptions', 'create')) { <button class="btn btn-primary btn-sm" (click)="openNew()">+ {{ 'subs.provision' | t }}</button> }
    </div>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr><th>{{ 'subs.label' | t }}</th><th>{{ 'common.status' | t }}</th><th>{{ 'subs.expires' | t }}</th><th>{{ 'subs.plan' | t }}</th><th>{{ 'subs.panels' | t }}</th></tr></thead>
        <tbody>
          @for (s of list(); track s.id) {
            <tr class="hover cursor-pointer" (click)="openDetail(s.id)">
              <td><div class="font-medium">{{ s.label || s.id.slice(0, 8) }}</div><div class="text-xs opacity-60 mono">{{ s.token_prefix }}…</div></td>
              <td><span class="badge" [class]="badgeCls(s)">{{ 'status.' + shown(s) | t }}</span></td>
              <td [class.text-error]="s.phase === 'expired' || s.phase === 'grace'">{{ i18n.day(s.expires_at) }}</td>
              <td>{{ s.plan_id || '—' }}</td><td>{{ s.panels.join(', ') }}</td>
            </tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (newOpen()) {
      <div class="modal modal-open" (click)="newOpen.set(false)"><div class="modal-box" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ 'subs.provision' | t }}</h3>
        <div class="grid gap-3">
          <label class="form-control"><span class="label-text">{{ 'subs.plan' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="nf.plan_id">@for (p of plans(); track p.id) { <option [value]="p.id">{{ planName(p) }} — {{ p.price.amount }} {{ p.price.currency }}</option> }</select></label>
          @if (clients().length) { <label class="form-control"><span class="label-text">{{ 'subs.client' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="nf.client_id"><option value="">—</option>@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></label> }
          <label class="form-control"><span class="label-text">{{ 'subs.label' | t }}</span><input class="input input-bordered" [(ngModel)]="nf.label" /></label>
          <label class="form-control"><span class="label-text">{{ 'common.language' | t }}</span><select class="select select-bordered" [(ngModel)]="nf.language">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
        </div>
        <div class="modal-action"><button class="btn" (click)="newOpen.set(false)">{{ 'common.cancel' | t }}</button><button class="btn btn-primary" (click)="provision()" [disabled]="!nf.plan_id">{{ 'common.create' | t }}</button></div>
      </div></div>
    }

    @if (d(); as s) {
      <div class="modal modal-open" (click)="d.set(null)"><div class="modal-box max-w-3xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg">{{ s.label || s.id.slice(0, 8) }}
          <span class="badge ms-2" [class]="badgeCls(s)">{{ 'status.' + shown(s) | t }}</span></h3>
        <p class="text-sm opacity-70 mb-3">{{ 'subs.expires' | t }}: {{ i18n.day(s.expires_at) }} · {{ 'subs.plan' | t }}: {{ s.plan_id || '—' }}</p>
        <div class="text-xs opacity-60 mb-1">{{ 'subs.link' | t }}</div>
        <div class="flex gap-2 items-start"><code class="mono text-xs bg-base-200 rounded p-2 grow">{{ s.url }}</code><button class="btn btn-sm" (click)="act.copy(s.url)">{{ 'common.copy' | t }}</button></div>
        <p class="text-xs opacity-60 mt-1">{{ 'subs.linkWarning' | t }}</p>
        @if (auth.can('subscriptions', 'update') && s.status !== 'revoked') {
          <div class="flex flex-wrap gap-2 mt-4 items-center">
            @if (s.status === 'active') { <button class="btn btn-sm btn-warning" (click)="doAction('suspend')">{{ 'subs.suspend' | t }}</button> }
            @else { <button class="btn btn-sm btn-success" (click)="doAction('resume')">{{ 'subs.resume' | t }}</button> }
            <div class="join"><input class="input input-bordered input-sm join-item w-20" type="number" min="1" max="3650" [(ngModel)]="days" /><button class="btn btn-sm join-item" (click)="extend()">{{ 'subs.extend' | t }} ({{ 'common.days' | t }})</button></div>
            @if (auth.can('remnawave', 'update')) { <button class="btn btn-sm" (click)="confirmDo('reset-traffic')">{{ 'subs.resetTraffic' | t }}</button>
              <button class="btn btn-sm btn-outline btn-error" (click)="confirmDo('revoke')">{{ 'subs.revoke' | t }}</button> }
          </div>
        }
        @if (sync().length) {
          <div class="mt-3 text-sm"><span class="opacity-60">{{ 'subs.panelSync' | t }}:</span>
            @for (r of sync(); track r.panel_id) { <span class="badge ms-1" [class]="r.ok ? 'badge-success' : 'badge-error'" [title]="r.error || ''">{{ r.panel_id }} {{ r.ok ? '✓' : '✕' }}</span> }</div>
        }
        <h4 class="font-semibold mt-5 mb-2">{{ 'subs.devices' | t }}</h4>
        @for (p of hwid(); track p.panel_id) {
          <div class="text-xs opacity-60">{{ p.panel_id }}@if (p.error) { · <span class="text-error">{{ p.error }}</span> }</div>
          <ul class="mb-2 text-sm">@for (x of p.devices || []; track x.hwid) {
            <li class="flex items-center gap-2 py-1"><span class="grow">{{ x.model || x.platform || "?" }} <span class="opacity-60">{{ x.platform }} {{ x.os_version }}</span> · <span class="mono text-xs opacity-50">{{ x.hwid.slice(0, 10) }}</span></span>
              @if (auth.can('subscriptions', 'update')) { <button class="btn btn-xs btn-ghost text-error" (click)="removeHwid(p.panel_id, x.hwid)">{{ 'subs.removeDevice' | t }}</button> }</li>
          } @empty { <li class="opacity-60">{{ 'subs.noDevices' | t }}</li> }</ul>
        }
        <div class="modal-action"><button class="btn" (click)="d.set(null)">{{ 'common.close' | t }}</button></div>
      </div></div>
    }`,
})
export class Subscriptions implements OnInit {
  private api = inject(Api);
  act = inject(Act); auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS;
  list = signal<any[]>([]); d = signal<any>(null); hwid = signal<any[]>([]); sync = signal<any[]>([]);
  // En gracia/vencida se muestra aparte aunque el estado guardado siga "active" (el servicio aún funciona durante la gracia).
  shown = (s: any) => (s.status === 'active' && (s.phase === 'grace' || s.phase === 'expired') ? (s.phase === 'grace' ? 'grace' : 'expired') : s.status);
  badgeCls = (s: any) => ({ active: 'badge-success', grace: 'badge-warning', expired: 'badge-error', revoked: 'badge-error' } as Record<string, string>)[this.shown(s)] ?? 'badge-warning';
  newOpen = signal(false); plans = signal<any[]>([]); clients = signal<any[]>([]);
  days = 30; nf: any = { plan_id: '', client_id: '', label: '', language: 'es' };

  ngOnInit() { this.load(); }
  expired = (s: any) => new Date(s.expires_at).getTime() <= Date.now();
  planName = (p: any) => p.names?.[this.i18n.lang()] || p.names?.es || p.names?.en || p.id;
  async load() { const r = await this.act.run(() => this.api.get('/api/subscriptions')); if (r) this.list.set(r.subscriptions); }

  async openNew() {
    this.nf = { plan_id: '', client_id: '', label: '', language: this.i18n.lang() };
    const p = await this.act.run(() => this.api.get('/api/plans'));
    if (!p) return;
    this.plans.set(p.plans.filter((x: any) => x.active));
    if (this.auth.can('clients')) { const c = await this.act.run(() => this.api.get('/api/clients')); this.clients.set(c ? c.clients : []); } else this.clients.set([]);
    this.newOpen.set(true);
  }
  async provision() {
    const b = { ...this.nf, client_id: this.nf.client_id || undefined, label: this.nf.label || undefined };
    const r = await this.act.run(() => this.api.post('/api/subscriptions/provision', b), 'common.saved');
    if (r) { this.newOpen.set(false); await this.load(); this.d.set(r.subscription); this.sync.set([]); this.hwid.set([]); }
  }
  async openDetail(id: string) {
    this.sync.set([]); this.hwid.set([]);
    const r = await this.act.run(() => this.api.get(`/api/subscriptions/${id}`));
    if (!r) return;
    this.d.set(r.subscription);
    const h = await this.act.run(() => this.api.get(`/api/subscriptions/${id}/hwid`));
    this.hwid.set(h ? h.panels : []);
  }
  private async refreshOne(s: any) { const keep = this.d()?.url; this.d.set({ ...this.d(), ...s, url: keep }); await this.load(); }
  async doAction(what: 'suspend' | 'resume') {
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/${what}`), 'common.saved');
    if (r) { this.sync.set(r.panel_sync || []); await this.refreshOne(r.subscription); }
  }
  async extend() {
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/extend`, { days: Number(this.days) }), 'common.saved');
    if (r) { this.sync.set(r.panel_sync || []); await this.refreshOne(r.subscription); }
  }
  async confirmDo(what: 'reset-traffic' | 'revoke') {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/${what}`), 'common.saved');
    if (r) this.sync.set(r.panel_sync || []);
  }
  async removeHwid(panel: string, hwid: string) {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/subscriptions/${this.d().id}/hwid/${encodeURIComponent(panel)}/${encodeURIComponent(hwid)}`), 'common.saved');
    if (r) { const h = await this.act.run(() => this.api.get(`/api/subscriptions/${this.d().id}/hwid`)); if (h) this.hwid.set(h.panels); }
  }
}
