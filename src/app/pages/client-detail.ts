import { UsageChart } from '../shared/usage-chart';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { ClientChat } from '../shared/client-chat';
import { PortalAccess } from '../shared/portal-access';
import { Realtime } from '../core/realtime';
import { Subscription } from 'rxjs';
import { I18n, TPipe } from '../i18n/i18n';

type Tab = 'summary' | 'chat' | 'subs' | 'pays' | 'activity' | 'notes';
const GB = 1024 ** 3;
const ONLINE_MS = 3 * 60000;

// Ficha 360° del cliente: perfil, suscripciones con datos en vivo, pagos, chat (Telegram), actividad y notas.
@Component({
  selector: 'app-client-detail',
  imports: [FormsModule, RouterLink, TPipe, ClientChat, PortalAccess, UsageChart],
  template: `
    <a routerLink="/clients" class="btn btn-ghost btn-sm mb-2">{{ 'cd.back' | t }}</a>
    @if (d(); as d) {
      @let c = d.client;
      <div class="flex flex-wrap items-start gap-3 mb-4">
        <div class="avatar placeholder"><div class="bg-primary text-primary-content rounded-full w-12"><span class="text-lg">{{ initials(c.name) }}</span></div></div>
        <div class="grow min-w-0">
          <h1 class="text-2xl font-semibold">{{ c.name }}</h1>
          <div class="text-sm opacity-70 flex flex-wrap gap-x-3">
            @if (c.telegram_username) { <span>@{{ c.telegram_username }}</span> } @if (c.telegram_id) { <span>TG {{ c.telegram_id }}</span> }
            @if (c.email) { <span>{{ c.email }}</span> } @if (c.whatsapp || c.phone) { <span>{{ c.whatsapp || c.phone }}</span> } @if (c.country) { <span>{{ c.country }}</span> }
          </div>
          <div class="flex flex-wrap gap-1 mt-1">
            <span class="badge" [class]="c.state === 'activo' ? 'badge-success' : c.state === 'bloqueado' ? 'badge-error' : c.state === 'suspendido' ? 'badge-warning' : 'badge-ghost'">{{ 'cstate.' + c.state | t }}</span>
            <span class="badge badge-outline">{{ 'stage.' + c.pipeline_stage | t }}</span>
            @for (tg of c.tags || []; track tg) { <span class="badge badge-ghost">{{ tg }}</span> }
          </div>
        </div>
        <div class="flex gap-2">
          <button class="btn btn-sm btn-ghost" (click)="load(true)">↻ {{ 'cd.refresh' | t }}</button>
          @if (auth.can('clients', 'update') && !c.erased) { <a class="btn btn-sm" [routerLink]="['/clients']" [queryParams]="{ edit: c.id }">✏️ {{ 'cd.edit' | t }}</a> }
          @if (auth.can('clients', 'update') && !c.erased) {
            @if (c.state === 'bloqueado' || c.state === 'suspendido') { <button class="btn btn-sm btn-success" (click)="setState('activo')">▶️ {{ 'ses.reactivate' | t }}</button> }
            @if (c.state !== 'suspendido' && c.state !== 'bloqueado') { <button class="btn btn-sm btn-warning btn-outline" (click)="setState('suspendido')">⏸ {{ 'ses.suspend' | t }}</button> }
            @if (c.state !== 'bloqueado') { <button class="btn btn-sm btn-error btn-outline" (click)="setState('bloqueado')">⛔ {{ 'ses.block' | t }}</button> }
          }
          @if (auth.can('clients', 'delete') && !c.erased) { <button class="btn btn-sm btn-ghost text-error" (click)="askDelete()">🗑 {{ 'common.delete' | t }}</button> }
        </div>
      </div>
      @if (c.erased) { <div class="alert alert-warning mb-4 text-sm">🧹 {{ 'del.erasedBanner' | t }} {{ c.erased_at ? i18n.date(c.erased_at) : '' }}</div> }

      <div class="stats stats-vertical sm:stats-horizontal shadow w-full mb-4 bg-base-100">
        <div class="stat"><div class="stat-title">{{ 'cd.activeSubs' | t }}</div><div class="stat-value text-2xl">{{ activeSubs() }}</div><div class="stat-desc">{{ 'cd.nextExpiry' | t }}: {{ nextExpiry() ? i18n.day(nextExpiry()) : '—' }}</div></div>
        <div class="stat"><div class="stat-title">{{ 'cd.totalPaid' | t }}</div><div class="stat-value text-2xl">{{ paidText() || '—' }}</div><div class="stat-desc">{{ 'cd.pending' | t }}: {{ d.pending_payments }}</div></div>
        <div class="stat cursor-pointer" (click)="tab.set('chat')"><div class="stat-title">{{ 'msg.title' | t }}</div><div class="stat-value text-2xl">{{ d.messages.total }}</div>
          <div class="stat-desc">@if (d.messages.unread) { <span class="text-error">{{ d.messages.unread }} {{ 'msg.unread' | t }}</span> } @if (d.messages.open) { <span class="text-success"> · ● {{ 'msg.open' | t }}</span> }</div></div>
      </div>

      <div role="tablist" class="tabs tabs-bordered mb-3 overflow-x-auto">
        @for (x of tabs; track x.k) { <a role="tab" class="tab whitespace-nowrap" [class.tab-active]="tab() === x.k" (click)="tab.set(x.k)">{{ x.l | t }}@if (x.k === 'chat' && d.messages.unread) { <span class="badge badge-error badge-xs ms-1">{{ d.messages.unread }}</span> }</a> }
      </div>

      @switch (tab()) {
        @case ('summary') {
          <div class="grid gap-4 lg:grid-cols-2">
            <div class="card bg-base-100 shadow lg:col-span-2"><div class="card-body p-4 text-sm gap-2">
              <div class="flex flex-wrap items-center gap-2"><h2 class="font-semibold grow">🔐 {{ 'ses.title' | t }} ({{ sessions().length }})</h2>
                <button class="btn btn-ghost btn-xs" (click)="loadSessions()">↻</button>
                @if (auth.can('clients', 'update') && sessions().length) { <button class="btn btn-xs btn-warning" (click)="closeAllSessions()">🔌 {{ 'ses.closeClient' | t }}</button> }</div>
              @for (x of sessions(); track x.id) {
                <div class="flex flex-wrap items-center gap-2 bg-base-200 rounded px-2 py-1">
                  <span class="badge badge-xs" [class]="x.online ? 'badge-success' : 'badge-ghost'"></span>
                  <span class="font-medium">{{ x.device }}</span><span class="opacity-60 mono text-xs">{{ x.ip || '—' }}</span>
                  <span class="opacity-60 text-xs grow">{{ 'ses.since' | t }} {{ i18n.date(x.created_at) }} · {{ 'ses.lastSeen' | t }} {{ i18n.date(x.last_seen) }}</span>
                  @if (auth.can('clients', 'update')) { <button class="btn btn-ghost btn-xs text-error" (click)="closeSession(x)">✕ {{ 'ses.close' | t }}</button> }
                </div>
              } @empty { <div class="opacity-60">{{ 'ses.none' | t }}</div> }
            </div></div>
            <div class="card bg-base-100 shadow"><div class="card-body p-4 text-sm gap-1">
              <h2 class="font-semibold mb-1">{{ 'cd.contact' | t }}</h2>
              <div><span class="opacity-60">{{ 'common.email' | t }}:</span> {{ c.email || '—' }}</div>
              <div><span class="opacity-60">WhatsApp / {{ 'cd.phone' | t }}:</span> {{ c.whatsapp || c.phone || '—' }}</div>
              <div><span class="opacity-60">Telegram:</span> {{ c.telegram_username ? '@' + c.telegram_username : '' }} {{ c.telegram_id || '—' }}</div>
              <div><span class="opacity-60">{{ 'common.country' | t }} / {{ 'common.language' | t }}:</span> {{ c.country || '—' }} / {{ c.lang || '—' }}</div>
              <div><span class="opacity-60">{{ 'clients.source' | t }}:</span> {{ c.source || '—' }}</div>
              <div><span class="opacity-60">{{ 'cd.since' | t }}:</span> {{ i18n.date(c.createdAt) }}</div>
              @if (c.preferred_channel) { <div><span class="opacity-60">💬 {{ 'cx.channel' | t }}:</span> {{ 'cx.ch.' + c.preferred_channel | t }}</div> }
              @if (c.main_device) { <div><span class="opacity-60">📱 {{ 'cx.device' | t }}:</span> {{ 'cx.dev.' + c.main_device | t }}</div> }
              @if (c.timezone) { <div><span class="opacity-60">🕒 {{ 'cx.tz' | t }}:</span> {{ c.timezone }}</div> }
              <div class="flex flex-wrap gap-1 my-1">
                <span class="badge badge-sm" [class]="c.terms_accepted_at ? 'badge-success' : 'badge-warning'" [title]="c.terms_accepted_at ? i18n.date(c.terms_accepted_at) : ''">{{ (c.terms_accepted_at ? 'cx.termsYes' : 'cx.termsNo') | t }}</span>
                <span class="badge badge-sm" [class]="c.marketing_opt_out ? 'badge-ghost' : 'badge-info'">{{ (c.marketing_opt_out ? 'cx.mktNo' : 'cx.mktYes') | t }}</span>
                @if (c.billing?.doc_type) { <span class="badge badge-sm badge-outline">🧾 {{ c.billing.doc_type }} {{ c.billing.doc_number }}</span> }
              </div>
              <div><span class="opacity-60">{{ 'cd.registered' | t }}:</span> {{ c.registered_at ? i18n.date(c.registered_at) : ('cd.notRegistered' | t) }}</div>
              <div class="flex flex-wrap items-center gap-2 mt-1"><span class="opacity-60">{{ 'pa.webAccess' | t }}:</span>
                <span class="badge badge-sm" [class]="!c.portal_status?.enabled ? 'badge-ghost' : c.portal_status.must_change ? 'badge-warning' : 'badge-success'">{{ (!c.portal_status?.enabled ? 'pa.none' : c.portal_status.must_change ? 'pa.pending' : 'pa.active') | t }}</span>
                <button class="btn btn-xs" (click)="access.set(true)">🔐 {{ 'pa.manage' | t }}</button></div>
            </div></div>
            <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
              <h2 class="font-semibold">{{ 'clients.subs' | t }}</h2>
              @for (s of d.subscriptions; track s.id) {
                <div class="border border-base-300 rounded-box p-3 text-sm">
                  <div class="flex items-center gap-2"><span class="font-medium grow">{{ s.label || s.plan_name || s.id.slice(0, 8) }}@if (s.plan_name && s.label) { <span class="opacity-60"> — {{ s.plan_name }}</span> }</span>
                    <span class="badge badge-sm" [class]="badge(s)">{{ 'status.' + shown(s) | t }}</span></div>
                  <div class="opacity-70 text-xs">{{ 'subs.expires' | t }}: {{ i18n.day(s.expires_at) }} ({{ s.days_left }} {{ 'common.days' | t }})</div>
                  @if (s.live?.available) {
                    <div class="grid grid-cols-2 gap-x-3 text-xs mt-2">
                      <div>{{ 'cd.traffic' | t }}: {{ bytes(s.live.used_bytes) }} / {{ s.live.limit_bytes ? bytes(s.live.limit_bytes) : '∞' }}</div>
                      <div>{{ 'cd.devices' | t }}: {{ s.live.devices.length }}{{ s.live.hwid_limit ? ' / ' + s.live.hwid_limit : '' }}</div>
                      <div>@if (online(s.live)) { <span class="text-success">● {{ 'cd.online' | t }}</span> } @else { {{ 'cd.lastSeen' | t }}: {{ s.live.online_at ? i18n.date(s.live.online_at) : '—' }} }@if (s.live.last_node) { · {{ s.live.last_node }} }</div>
                      <div class="truncate" [title]="s.live.user_agent || ''">{{ 'cd.app' | t }}: {{ s.live.user_agent || '—' }}</div>
                    </div>
                  } @else { <div class="text-xs text-warning mt-1">{{ 'cd.noLive' | t }}</div> }
                </div>
              } @empty { <div class="text-sm opacity-60">{{ 'common.empty' | t }}</div> }
            </div></div>
          </div>
          @if (auth.can('usage')) { <div class="mt-4"><app-usage-chart [clientId]="c.id" [subs]="d.subscriptions" /></div> }
        }
        @case ('chat') {
          <div class="card bg-base-100 shadow"><div class="card-body p-3 h-[65vh]">
            @if (auth.can('messages', 'view')) { <app-client-chat [clientId]="c.id" (changed)="load()" /> } @else { <div class="opacity-60">{{ 'common.forbidden' | t }}</div> }
          </div></div>
        }
        @case ('subs') {
          <div class="overflow-x-auto bg-base-100 rounded-box shadow"><table class="table table-sm">
            <thead><tr><th>{{ 'subs.label' | t }}</th><th>{{ 'subs.plan' | t }}</th><th>{{ 'common.status' | t }}</th><th>{{ 'subs.expires' | t }}</th><th>{{ 'cd.traffic' | t }}</th><th>{{ 'cd.devices' | t }}</th><th>{{ 'cd.lastSeen' | t }}</th><th>{{ 'cd.app' | t }}</th></tr></thead>
            <tbody>@for (s of d.subscriptions; track s.id) {
              <tr class="hover cursor-pointer" (click)="openSub(s.id)">
                <td>{{ s.label || s.id.slice(0, 8) }}</td><td>{{ s.plan_name || '—' }}</td>
                <td><span class="badge badge-sm" [class]="badge(s)">{{ 'status.' + shown(s) | t }}</span></td>
                <td class="whitespace-nowrap">{{ i18n.day(s.expires_at) }}</td>
                <td class="whitespace-nowrap">{{ s.live?.available ? bytes(s.live.used_bytes) + ' / ' + (s.live.limit_bytes ? bytes(s.live.limit_bytes) : '∞') : '—' }}</td>
                <td>{{ s.live?.available ? s.live.devices.length + (s.live.hwid_limit ? ' / ' + s.live.hwid_limit : '') : '—' }}</td>
                <td class="whitespace-nowrap">@if (online(s.live)) { <span class="text-success">● {{ 'cd.online' | t }}</span> } @else { {{ s.live?.online_at ? i18n.date(s.live.online_at) : '—' }} }</td>
                <td class="max-w-40 truncate">{{ s.live?.user_agent || '—' }}</td>
              </tr>
            } @empty { <tr><td colspan="8" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }</tbody>
          </table></div>
        }
        @case ('pays') {
          <div class="overflow-x-auto bg-base-100 rounded-box shadow"><table class="table table-sm">
            <thead><tr><th>{{ 'cd.date' | t }}</th><th>{{ 'subs.plan' | t }}</th><th>{{ 'cd.amount' | t }}</th><th>{{ 'cd.method' | t }}</th><th>{{ 'common.status' | t }}</th><th>{{ 'cd.reference' | t }}</th><th></th></tr></thead>
            <tbody>@for (p of d.payments; track p.id) {
              <tr><td class="whitespace-nowrap">{{ i18n.date(p.createdAt) }}</td><td>{{ p.plan_id }}@if (p.plan_snapshot?.duration_days) { <span class="opacity-60"> · {{ p.plan_snapshot.duration_days }} d</span> }@if (p.period?.from) { <div class="text-xs opacity-70 whitespace-nowrap">📅 {{ i18n.day(p.period.from) }} → {{ i18n.day(p.period.to) }}</div> }</td><td class="whitespace-nowrap">{{ p.amount }} {{ p.currency }}</td>
                <td>{{ p.method_id }}</td><td><span class="badge badge-sm" [class]="payBadge(p.state_effective)">{{ 'st.' + p.state_effective | t }}</span></td><td class="text-xs max-w-48 truncate">{{ p.reference || '—' }}</td><td>@if (p.state === 'paid') { <a class="btn btn-xs" [href]="'/api/receipts/payment/' + p.id + '/pdf'" [title]="'rcpt.download' | t">📄 PDF</a> }</td></tr>
            } @empty { <tr><td colspan="7" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }</tbody>
          </table></div>
          <p class="text-xs opacity-60 mt-2">🔏 {{ 'rcpt.hint' | t }}</p>
        }
        @case ('activity') {
          <div class="bg-base-100 rounded-box shadow"><ul class="divide-y divide-base-300">
            @for (e of d.activity; track $index) {
              <li class="p-3 text-sm flex flex-wrap gap-x-3"><span class="opacity-60 whitespace-nowrap">{{ i18n.date(e.at) }}</span><span class="font-medium">{{ actionName(e.action) }}</span><span class="opacity-70">{{ e.actor }}</span>
                @if (e.meta?.via) { <span class="badge badge-ghost badge-sm">{{ e.meta.via }}</span> }</li>
            } @empty { <li class="p-6 text-center opacity-60 text-sm">{{ 'cd.noActivity' | t }}</li> }
          </ul></div>
        }
        @case ('notes') {
          <div class="card bg-base-100 shadow"><div class="card-body p-4">
            @if (auth.can('clients', 'update')) {
              <div class="flex gap-2 mb-3"><input class="input input-bordered input-sm grow" maxlength="1000" [placeholder]="'clients.notePlaceholder' | t" [ngModel]="note()" (ngModelChange)="note.set($event)" (keyup.enter)="addNote()" />
                <button class="btn btn-sm" [disabled]="!note().trim()" (click)="addNote()">{{ 'clients.addNote' | t }}</button></div>
            }
            <ul class="space-y-2 text-sm">@for (n of d.notes; track $index) { <li class="bg-base-200 rounded p-2"><span class="opacity-60 text-xs">{{ i18n.date(n.createdAt) }}</span><br />{{ n.text }}</li> }
              @empty { <li class="opacity-60">{{ 'common.empty' | t }}</li> }</ul>
          </div></div>
        }
      }
      @if (del(); as u) {
        <div class="modal modal-open" (click)="del.set(null)"><div class="modal-box max-w-lg" (click)="$event.stopPropagation()">
          @if (u.empty) {
            <h3 class="font-bold text-lg mb-2">🗑 {{ 'del.removeTitle' | t }}</h3>
            <p class="text-sm mb-3">{{ 'del.removeText' | t }}@if (u.messages) { {{ ' ' }}{{ tn('del.removeMsgs', u.messages) }} }</p>
          } @else {
            <h3 class="font-bold text-lg mb-2">🧹 {{ 'del.eraseTitle' | t }}</h3>
            <p class="text-sm mb-2">{{ 'del.eraseIntro' | t }}</p>
            <div class="grid sm:grid-cols-2 gap-2 text-sm mb-3">
              <div class="bg-error/10 rounded p-2"><div class="font-semibold mb-1">{{ 'del.goes' | t }}</div><ul class="list-disc ms-4">
                <li>{{ 'del.goes1' | t }}</li><li>{{ 'del.goes2' | t }}</li><li>{{ 'del.goes3' | t }}</li><li>{{ 'del.goes4' | t }}</li></ul></div>
              <div class="bg-success/10 rounded p-2"><div class="font-semibold mb-1">{{ 'del.stays' | t }}</div><ul class="list-disc ms-4">
                <li>{{ tn('del.stays1', u.payments) }}</li><li>{{ 'del.stays2' | t }}</li><li>{{ 'del.stays3' | t }}</li></ul></div>
            </div>
            @if (u.verifying) { <div class="alert alert-error text-sm mb-3">{{ tn('del.verifying', u.verifying) }}</div> }
            @if (u.active_subscriptions) {
              <label class="label cursor-pointer justify-start gap-2 bg-warning/10 rounded p-2 mb-3"><input type="checkbox" class="checkbox checkbox-warning checkbox-sm" [(ngModel)]="revoke" />
                <span class="label-text">{{ tn('del.active', u.active_subscriptions) }}@if (u.active_until) { ({{ 'del.until' | t }} {{ i18n.day(u.active_until) }}) }. {{ 'del.revokeOk' | t }}</span></label>
            }
            <p class="text-xs opacity-70 mb-3">{{ 'del.irreversible' | t }}</p>
          }
          <label class="form-control"><span class="label-text">{{ 'del.typeName' | t }} <b>{{ c.name }}</b></span><input class="input input-bordered input-sm" [(ngModel)]="confirmName" autocomplete="off" /></label>
          <div class="modal-action">
            <button class="btn" (click)="del.set(null)">{{ 'common.close' | t }}</button>
            <button class="btn btn-error" [disabled]="!canConfirm(u, c.name)" (click)="doDelete(u)">{{ u.empty ? ('del.removeBtn' | t) : ('del.eraseBtn' | t) }}</button>
          </div>
        </div></div>
      }
      @if (access()) { <app-portal-access [clientId]="c.id" [name]="c.name" (closed)="access.set(false)" (changed)="quiet()" /> }
    } @else { <div class="skeleton h-96 w-full"></div> }`,
})
export class ClientDetail implements OnInit, OnDestroy {
  private rt = inject(Realtime); private sub: Subscription | null = null; private soon: ReturnType<typeof setTimeout> | null = null;
  private api = inject(Api); private act = inject(Act); private route = inject(ActivatedRoute); private router = inject(Router);
  auth = inject(Auth); i18n = inject(I18n);
  sessions = signal<any[]>([]);
  async loadSessions() { try { this.sessions.set((await this.api.get(`/api/clients/${this.id}/sessions`)).sessions || []); } catch { this.sessions.set([]); } }
  async closeSession(x: any) {
    const r = await this.act.run(() => this.api.delete(`/api/clients/${this.id}/sessions/${x.id}`), 'ses.closed');
    if (r) this.loadSessions();
  }
  async closeAllSessions() {
    if (!confirm(this.i18n.t('ses.closeClientAsk').replace('{name}', this.d()?.client?.name || ''))) return;
    const r = await this.act.run(() => this.api.post(`/api/clients/${this.id}/sessions/close`, {}), 'ses.closed');
    if (r) this.loadSessions();
  }
  // Suspender (pausa la VPN; puede entrar a mivpn a pagar), bloquear (pausa la VPN y lo saca de mivpn) o reactivar.
  async setState(state: string) {
    if (!confirm(this.i18n.t('ses.ask.' + state).replace('{name}', this.d()?.client?.name || ''))) return;
    const r: any = await this.act.run(() => this.api.patch(`/api/clients/${this.id}`, { state }), 'common.saved');
    if (!r) return;
    const e = r.effect;
    if (e && e.panel_failed) alert(this.i18n.t('ses.panelFailed'));
    await this.load(true); await this.loadSessions();
  }
  del = signal<any>(null); confirmName = ''; revoke = false;
  tn = (k: string, n: number) => this.i18n.t(k).replace('{n}', String(n));
  canConfirm = (u: any, name: string) => this.confirmName.trim().toLowerCase() === String(name || '').trim().toLowerCase() && !u.verifying && (!u.active_subscriptions || this.revoke || u.empty);
  d = signal<any>(null); tab = signal<Tab>('summary'); note = signal(''); access = signal(false);
  tabs: { k: Tab; l: string }[] = [{ k: 'summary', l: 'cd.tabSummary' }, { k: 'chat', l: 'cd.tabChat' }, { k: 'subs', l: 'cd.tabSubs' }, { k: 'pays', l: 'cd.tabPays' }, { k: 'activity', l: 'cd.tabActivity' }, { k: 'notes', l: 'cd.tabNotes' }];
  private id = '';

  activeSubs = computed(() => (this.d()?.subscriptions || []).filter((s: any) => s.status === 'active' && (s.phase === 'active' || s.phase === 'grace')).length);
  nextExpiry = computed(() => (this.d()?.subscriptions || []).filter((s: any) => s.status === 'active').map((s: any) => s.expires_at).sort()[0] || '');
  paidText = computed(() => Object.entries(this.d()?.paid_totals || {}).map(([cur, n]) => `${Math.round(Number(n) * 100) / 100} ${cur}`).join(' · '));

  shown = (s: any) => (s.status === 'suspended' ? 'suspended' : s.phase === 'grace' ? 'grace' : s.phase === 'expired' ? 'expired' : s.status);
  badge = (s: any) => ({ active: 'badge-success', grace: 'badge-warning', expired: 'badge-error', suspended: 'badge-warning', revoked: 'badge-error' } as Record<string, string>)[this.shown(s)] || 'badge-ghost';
  payBadge = (st: string) => ({ pending: 'badge-ghost', verifying: 'badge-warning', paid: 'badge-success', rejected: 'badge-error', expired: 'badge-neutral' } as Record<string, string>)[st] || 'badge-ghost';
  online = (l: any) => !!l?.online_at && Date.now() - new Date(l.online_at).getTime() < ONLINE_MS;
  bytes = (n: number) => { const v = Number(n || 0); return v >= GB ? `${(v / GB).toFixed(v >= 10 * GB ? 0 : 1)} GB` : `${Math.round(v / 1024 ** 2)} MB`; };
  initials = (n: string) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();
  // Nombre legible de la acción de la bitácora (si no hay traducción, la clave tal cual).
  actionName = (a: string) => { const k = 'act.' + a; const v = this.i18n.t(k); return v === k ? a : v; };

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    const t = this.route.snapshot.queryParamMap.get('tab') as Tab | null;
    if (t && this.tabs.some((x) => x.k === t)) this.tab.set(t);
    this.load(); this.loadSessions();
    // Mensajes nuevos de este cliente: se actualizan los contadores de la ficha (el chat se actualiza solo).
    this.sub = this.rt.events.subscribe((e) => {
      if (e.client_id !== this.id || (e.type !== 'message' && e.type !== 'conversation')) return;
      if (this.soon) clearTimeout(this.soon);
      this.soon = setTimeout(() => this.quiet(), 800);
    });
  }
  ngOnDestroy() { this.sub?.unsubscribe(); if (this.soon) clearTimeout(this.soon); }
  async load(fresh = false) {
    const r = await this.act.run(() => this.api.get(`/api/clients/${this.id}/overview`, { lang: this.i18n.lang(), fresh: fresh ? '1' : undefined }));
    if (r) this.d.set(r);
  }
  // Recarga sin indicador de carga (para los avisos en tiempo real).
  async quiet() { try { this.d.set(await this.api.get(`/api/clients/${this.id}/overview`, { lang: this.i18n.lang() })); } catch { /* se verá al recargar */ } }
  // Borrar: si no tiene historial se elimina del todo; si lo tiene, se borran sus datos personales y queda lo contable.
  async askDelete() {
    const u = await this.act.run(() => this.api.get(`/api/clients/${this.id}/usage`));
    if (!u) return;
    this.confirmName = ''; this.revoke = false; this.del.set(u);
  }
  async doDelete(u: any) {
    const r = u.empty
      ? await this.act.run(() => this.api.delete(`/api/clients/${this.id}`), 'del.removed')
      : await this.act.run(() => this.api.post(`/api/clients/${this.id}/erase`, { confirm: this.confirmName, revoke_active: this.revoke }), 'del.erased');
    if (!r) return;
    this.del.set(null);
    if (!u.empty && (r as any).panel_failed) alert(this.i18n.t('del.panelFailed'));
    this.router.navigate(['/clients']);
  }
  openSub(id: string) { this.router.navigate(['/subscriptions'], { queryParams: { open: id } }); }
  async addNote() {
    const text = this.note().trim(); if (!text) return;
    const r = await this.act.run(() => this.api.post(`/api/clients/${this.id}/notes`, { text }), 'common.saved');
    if (r) { this.note.set(''); this.load(); }
  }
}
