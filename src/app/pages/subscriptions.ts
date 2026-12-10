import { RouterLink } from '@angular/router';
import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { LoadingService } from '../shared/loading.service';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

const LIVE_MS = 15000;          // cada cuánto se piden los datos en vivo de los paneles
const ONLINE_MS = 3 * 60000;    // conectado si tuvo tráfico en los últimos 3 minutos
const GB = 1024 ** 3;

// Suscripciones: lo nuestro (cliente, plan, vencimiento) + datos en vivo de los paneles (tráfico, conexión, app).
@Component({
  selector: 'app-subscriptions',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <h1 class="text-2xl grow">{{ 'subs.title' | t }} <span class="text-sm opacity-60">({{ shownList().length }}/{{ list().length }})</span></h1>
      @if (auth.can('subscriptions', 'create')) { <button class="btn btn-primary btn-sm" (click)="openNew()">+ {{ 'subs.provision' | t }}</button> }
    </div>
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <input class="input input-bordered input-sm w-72" [placeholder]="'subs.searchPh' | t" [ngModel]="q()" (ngModelChange)="q.set($event)" />
      <select class="select select-bordered select-sm" [ngModel]="fStatus()" (ngModelChange)="fStatus.set($event)">
        <option value="">{{ 'common.status' | t }}: {{ 'common.all' | t }}</option>
        @for (k of statusKeys; track k) { <option [value]="k">{{ 'status.' + k | t }}</option> }
        <option value="online">{{ 'subs.online' | t }}</option>
      </select>
      <div class="ms-auto flex items-center gap-2 text-xs">
        <span class="inline-block w-2 h-2 rounded-full" [class]="paused() ? 'bg-base-300' : (liveError() ? 'bg-error' : 'bg-success animate-pulse')"></span>
        <span class="opacity-70">{{ (paused() ? 'subs.paused' : 'subs.live') | t }}@if (liveAt()) { · {{ 'subs.updated' | t }} {{ clock(liveAt()) }} }</span>
        <button class="btn btn-ghost btn-xs" (click)="togglePause()">{{ (paused() ? 'subs.resumeLive' : 'subs.pause') | t }}</button>
        <button class="btn btn-ghost btn-xs" [attr.aria-label]="'common.refresh' | t" (click)="refreshAll()">↻</button>
      </div>
    </div>
    @for (p of panelErrors(); track p.panel_id) { <div class="alert alert-warning text-sm mb-2 py-2">{{ 'subs.panelDown' | t }}: <b>{{ p.panel_id }}</b> — {{ p.error }}</div> }

    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr>
          <th>{{ 'subs.colClient' | t }}</th><th>{{ 'common.status' | t }}</th><th>{{ 'subs.expires' | t }}</th>
          <th>{{ 'subs.colTraffic' | t }}</th><th>{{ 'subs.colLast' | t }}</th><th>{{ 'subs.colApp' | t }}</th><th>{{ 'subs.plan' | t }}</th><th>{{ 'subs.panels' | t }}</th>
        </tr></thead>
        <tbody>
          @for (s of shownList(); track s.id) {
            @let l = live()[s.id];
            <tr class="hover cursor-pointer" (click)="openDetail(s.id)">
              <td class="min-w-48">
                @if (s.client) { <div class="font-medium">{{ s.client.name }}</div><div class="text-xs opacity-60">{{ contact(s.client) }}</div> }
                @else { <div class="opacity-50 italic">{{ 'subs.noClient' | t }}</div> }
                <div class="text-xs opacity-60">{{ s.label || s.id.slice(0, 8) }} · <span class="mono">{{ s.token_prefix }}…</span></div>
              </td>
              <td class="whitespace-nowrap">
                <span class="badge badge-sm" [class]="badgeCls(s)">{{ 'status.' + shown(s) | t }}</span>
                @if (s.no_expiry) { <span class="badge badge-sm badge-info ms-1" [title]="'cour.noExpiry' | t">♾</span> } @else if (s.courtesy) { <span class="badge badge-sm badge-secondary ms-1" [title]="'cour.badge' | t">🎁</span> }
                @if (isOnline(l)) { <span class="badge badge-sm badge-success badge-outline ms-1">● {{ 'subs.online' | t }}</span> }
                @if (panelMismatch(s, l); as ps) { <div class="text-xs text-warning mt-1">{{ 'subs.panelStatus' | t }}: {{ ps }}</div> }
              </td>
              <td class="whitespace-nowrap" [class.text-error]="s.phase === 'expired' || s.phase === 'grace'">
                <div>{{ i18n.day(s.expires_at) }} <span class="text-xs opacity-60">{{ hm(s.expires_at) }}</span></div><div class="text-xs opacity-60">{{ rel(s.expires_at) }}</div>
                @if (l?.panel_expire_at) { <div class="text-xs" [class.text-warning]="l.expire_mismatch" [class.opacity-60]="!l.expire_mismatch" [title]="'exp.panelHelp' | t">@if (l.expire_mismatch) { ⚠️ } {{ 'exp.panel' | t }}: {{ i18n.date(l.panel_expire_at) }}</div> }
              </td>
              <td class="min-w-36">
                @if (l) {
                  <div class="text-xs whitespace-nowrap">{{ bytes(l.used_bytes) }} / {{ l.limit_bytes ? bytes(l.limit_bytes) : '∞' }}</div>
                  @if (l.limit_bytes) { <progress class="progress w-28 h-1.5" [class]="pct(l) >= 90 ? 'progress-error' : (pct(l) >= 70 ? 'progress-warning' : 'progress-primary')" [value]="pct(l)" max="100"></progress> }
                } @else { <span class="opacity-40">…</span> }
              </td>
              <td class="whitespace-nowrap text-xs">
                @if (l) { <div>{{ l.online_at ? rel(l.online_at) : ('subs.never' | t) }}</div>@if (l.last_node) { <div class="opacity-60">{{ l.last_node }}</div> } } @else { <span class="opacity-40">…</span> }
              </td>
              <td class="text-xs max-w-40">
                @if (l?.user_agent) { <div class="truncate" [title]="l.user_agent">{{ appName(l.user_agent) }}</div><div class="opacity-60">{{ rel(l.sub_opened_at) }}</div> } @else { <span class="opacity-40">—</span> }
              </td>
              <td class="text-xs">{{ planName(s.plan) || s.plan_id || '—' }}</td>
              <td class="text-xs">{{ s.panels.join(', ') }}</td>
            </tr>
          } @empty { <tr><td colspan="8" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (newOpen()) {
      <div class="modal modal-open" (click)="newOpen.set(false)"><div class="modal-box max-w-2xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ 'subs.provision' | t }}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'so.reason' | t }} *</span>
            <select class="select select-bordered" [(ngModel)]="nf.reason" (ngModelChange)="loadPayments()">
              <option value="" disabled>—</option>@for (r of reasons; track r) { <option [value]="r">{{ 'so.r.' + r | t }}</option> }</select></label>
          @if (nf.reason === 'sale') {
            <div class="sm:col-span-2 alert alert-info text-sm py-2"><span>💳 {{ 'so.saleHint' | t }} <a class="link font-semibold" routerLink="/payments" (click)="newOpen.set(false)">{{ 'so.goPayments' | t }}</a></span></div>
          }
          @if (clients().length) { <label class="form-control sm:col-span-2"><span class="label-text">{{ 'subs.client' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="nf.client_id" (ngModelChange)="loadPayments()"><option value="">—</option>@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}</option> }</select></label> }
          @if (nf.reason === 'sale') {
            <label class="form-control sm:col-span-2"><span class="label-text">{{ 'so.payment' | t }} *</span>
              <select class="select select-bordered" [(ngModel)]="nf.payment_id"><option value="">—</option>
                @for (p of payments(); track p.id) { <option [value]="p.id">{{ i18n.day(p.paid_at) }} · {{ p.amount }} {{ p.currency }} · {{ p.plan_id }}</option> }</select>
              @if (!payments().length) { <span class="label-text-alt text-warning mt-1">{{ 'so.noPayments' | t }}</span> }</label>
          }
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'subs.plan' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="nf.plan_id">@for (p of plans(); track p.id) { <option [value]="p.id">{{ planName(p) }} — {{ p.price.amount }} {{ p.price.currency }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'so.days' | t }}</span>
            <input type="number" min="1" max="3650" class="input input-bordered" [placeholder]="selPlan()?.duration_days || ''" [(ngModel)]="nf.days" [disabled]="nf.no_expiry" />
            @if (nf.reason === 'courtesy' && auth.isAdmin()) { <label class="label cursor-pointer justify-start gap-2 px-0"><input type="checkbox" class="checkbox checkbox-sm checkbox-info" [(ngModel)]="nf.no_expiry" /><span class="label-text">♾ {{ 'cour.noExpiry' | t }}</span></label> }
            @if (nf.reason === 'courtesy') { <span class="label-text-alt opacity-70 mt-1">🎁 {{ 'cour.formHelp' | t }}</span> }
            @if (expiryPreview(); as e) { <span class="label-text-alt opacity-70 mt-1">{{ 'so.expires' | t }}: {{ e }}</span> }
            @if (!auth.isAdmin() && nf.reason === 'trial') { <span class="label-text-alt text-warning mt-1">{{ 'so.trialMax' | t }}</span> }</label>
          <label class="form-control"><span class="label-text">{{ 'so.devices' | t }}</span>
            <input type="number" min="0" max="100" class="input input-bordered" [placeholder]="selPlan()?.hwid_limit ?? ''" [(ngModel)]="nf.hwid_limit" /></label>
          <label class="form-control"><span class="label-text">{{ 'so.traffic' | t }}</span>
            <input type="number" min="0" class="input input-bordered" [placeholder]="selPlan() ? (selPlan().traffic?.mode === 'quota' ? selPlan().traffic.gb : '0 = ∞') : ''" [(ngModel)]="nf.traffic_gb" />
            <span class="label-text-alt opacity-60 mt-1">{{ 'so.overrideHint' | t }}</span></label>
          <label class="form-control"><span class="label-text">{{ 'common.language' | t }}</span><select class="select select-bordered" [(ngModel)]="nf.language">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'subs.label' | t }}</span><input class="input input-bordered" maxlength="60" [placeholder]="'so.labelPh' | t" [(ngModel)]="nf.label" /></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'so.note' | t }}@if (needsNote()) { * }</span>
            <textarea class="textarea textarea-bordered" rows="2" maxlength="500" [placeholder]="'so.notePh' | t" [(ngModel)]="nf.note"></textarea></label>
          <div class="sm:col-span-2 p-3 rounded-box bg-base-200">
            <div class="text-sm font-semibold mb-1">📨 {{ 'so.send' | t }}</div>
            <div class="flex flex-wrap gap-4">@for (c of ['telegram', 'whatsapp', 'email']; track c) {
              <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="nf.send.includes(c)" (change)="toggleSend(c)" /><span class="label-text">{{ 'cx.ch.' + c | t }}</span></label> }</div>
            <span class="text-xs opacity-60">{{ 'so.sendHint' | t }}</span>
          </div>
        </div>
        <div class="modal-action"><button class="btn" (click)="newOpen.set(false)">{{ 'common.cancel' | t }}</button>
          <button class="btn btn-primary" (click)="provision()" [disabled]="!canCreate()">{{ 'common.create' | t }}</button></div>
      </div></div>
    }

    @if (d(); as s) {
      @let l = live()[s.id];
      @let row = byId()[s.id];
      <div class="modal modal-open" (click)="closeDetail()"><div class="modal-box max-w-3xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg">{{ row?.client?.name || s.label || s.id.slice(0, 8) }}
          <span class="badge ms-2" [class]="badgeCls(s)">{{ 'status.' + shown(s) | t }}</span>
          @if (isOnline(l)) { <span class="badge badge-success badge-outline ms-1">● {{ 'subs.online' | t }}</span> }
          @if (s.courtesy) { <span class="badge badge-secondary ms-1">🎁 {{ 'cour.badge' | t }}</span> } @if (s.no_expiry) { <span class="badge badge-info ms-1">♾ {{ 'cour.noExpiry' | t }}</span> }</h3>
        @if (s.courtesy && auth.isAdmin() && s.status !== 'revoked') {
          <label class="label cursor-pointer justify-start gap-2 py-0 mb-1"><input type="checkbox" class="toggle toggle-info toggle-sm" [checked]="s.no_expiry" (change)="toggleNoExpiry(s, $event)" /><span class="label-text text-sm">♾ {{ 'cour.noExpiry' | t }} <span class="opacity-60">— {{ 'cour.noExpiryHelp' | t }}</span></span></label>
        }
        <p class="text-sm opacity-70 mb-3">
          @if (row?.client) { {{ contact(row.client) }} · }
          {{ s.label || '—' }} · {{ 'subs.expires' | t }}: {{ i18n.date(s.expires_at) }} ({{ rel(s.expires_at) }}) · {{ 'subs.plan' | t }}: {{ planName(row?.plan) || s.plan_id || '—' }}
          @if (s.limits?.hwid_limit != null || s.limits?.traffic_gb != null) { <div class="text-xs mt-1"><span class="badge badge-sm badge-outline">⚙️ @if (s.limits.hwid_limit != null) { {{ s.limits.hwid_limit }} 📱 } @if (s.limits.traffic_gb != null) { · {{ s.limits.traffic_gb || '∞' }} GB }</span></div> }
          @if (s.admin_note) { <div class="text-xs mt-1 italic opacity-80">📝 {{ s.admin_note }}</div> }
          @if (s.edits?.length) { <details class="text-xs mt-1"><summary class="cursor-pointer opacity-70">✏️ {{ 'subs.edits' | t }} ({{ s.edits.length }})</summary>
            @for (h of s.edits; track $index) { <div class="opacity-80">{{ i18n.date(h.at) }} · {{ h.by }}: @for (c of h.changes; track $index) { {{ c.field }} {{ c.from ?? '—' }}→{{ c.to ?? '—' }}; } @if (h.note) { 📝 } </div> }</details> }
          @if (s.credit; as cr) {
            <div class="text-xs mt-1"><span class="badge badge-warning badge-sm">🧾 {{ 'subs.creditBadge' | t }}: {{ cr.days }} {{ 'common.days' | t }}</span>
              <span class="opacity-70 ms-1">{{ 'subs.creditFrom' | t }} {{ i18n.day(cr.from) }} · {{ cr.by }}</span>@if (cr.note) { <span class="italic ms-1">“{{ cr.note }}”</span> }</div>
          }
          @if (s.origin; as o) {
            <div class="text-xs mt-1 flex flex-wrap gap-2 items-center"><span class="badge badge-sm" [class]="o.reason === 'sale' ? 'badge-success' : o.reason === 'trial' ? 'badge-info' : 'badge-warning'">{{ 'so.r.' + o.reason | t }}</span>
              <span class="opacity-70">{{ o.by }} · {{ i18n.date(o.at) }}</span>@if (o.note) { <span class="italic">“{{ o.note }}”</span> }
              @if (o.overrides?.days || o.overrides?.hwid_limit != null || o.overrides?.traffic_gb != null) { <span class="opacity-60">⚙️ @if (o.overrides.days) { {{ o.overrides.days }} d } @if (o.overrides.hwid_limit != null) { · {{ o.overrides.hwid_limit }} 📱 } @if (o.overrides.traffic_gb != null) { · {{ o.overrides.traffic_gb || '∞' }} GB }</span> }</div>
          }
        </p>
        <!-- Acceso del cliente: QR para escanear, enlace, mensaje con los pasos y envío por Telegram / correo / WhatsApp -->
        <div class="grid gap-4 sm:grid-cols-[auto_1fr] items-start border border-base-300 rounded-box p-3">
          <div class="text-center">
            @if (acc()?.qr) { <img [src]="acc().qr" alt="QR" class="w-44 h-44 bg-white rounded mx-auto" /> } @else { <div class="skeleton w-44 h-44 mx-auto"></div> }
            <button class="btn btn-xs btn-ghost mt-1" [disabled]="!acc()?.qr" (click)="downloadQr()">⤓ {{ 'acc.downloadQr' | t }}</button>
          </div>
          <div class="min-w-0">
            <div class="font-semibold">{{ 'acc.title' | t }}</div>
            <div class="text-xs opacity-60 mb-1">{{ 'subs.link' | t }}@if (acc()?.rotated_at) { · {{ 'acc.rotatedAt' | t }}: {{ i18n.date(acc().rotated_at) }} }</div>
            <div class="flex gap-2 items-start"><code class="mono text-xs bg-base-200 rounded p-2 grow break-all">{{ s.url }}</code><button class="btn btn-sm" (click)="act.copy(s.url)">{{ 'common.copy' | t }}</button></div>
            <p class="text-xs opacity-60 mt-1">{{ 'acc.qrHint' | t }} {{ 'subs.linkWarning' | t }}</p>
            <div class="flex flex-wrap items-center gap-2 mt-3">
              <select class="select select-bordered select-xs" [attr.aria-label]="'acc.msgLang' | t" [title]="'acc.msgLang' | t" [ngModel]="accLang()" (ngModelChange)="setAccLang($event)">
                @for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }
              </select>
              @if (auth.can('subscriptions', 'update') && s.status !== 'revoked') {
                @for (c of channelList; track c) {
                  <button class="btn btn-xs" [class.btn-primary]="ch(c).ok" [disabled]="!ch(c).ok || sending()" [title]="reason(c)" (click)="send(c)">{{ sendKey[c] | t }}</button>
                }
              }
              <button class="btn btn-xs btn-ghost" [disabled]="!acc()" (click)="act.copy(acc()?.message?.text || '')">{{ 'acc.copyMsg' | t }}</button>
            </div>
            @for (c of channelList; track c) { @if (acc() && !ch(c).ok) { <div class="text-xs opacity-60 mt-1">{{ sendKey[c] | t }}: {{ reason(c) }}</div> } }
            <details class="mt-2"><summary class="text-xs cursor-pointer opacity-80">{{ 'acc.preview' | t }}</summary>
              <pre class="text-xs whitespace-pre-wrap break-words bg-base-200 rounded p-2 mt-1 max-h-64 overflow-auto" [attr.dir]="accLang() === 'ar' ? 'rtl' : 'ltr'">{{ acc()?.message?.text }}</pre></details>
            @if (auth.can('subscriptions', 'update') && s.status !== 'revoked') {
              <button class="btn btn-xs btn-outline btn-error mt-3" (click)="regenerate()">↻ {{ 'acc.regen' | t }}</button>
            }
          </div>
        </div>

        <h4 class="font-semibold mt-4 mb-1">{{ 'subs.inPanel' | t }} <span class="text-xs font-normal opacity-60">· {{ 'subs.live' | t }}</span></h4>
        <div class="overflow-x-auto"><table class="table table-xs">
          <thead><tr><th>{{ 'subs.panels' | t }}</th><th>{{ 'subs.panelStatus' | t }}</th><th>{{ 'exp.col' | t }}</th><th>{{ 'subs.colTraffic' | t }}</th><th>{{ 'subs.lifetime' | t }}</th><th>{{ 'subs.colLast' | t }}</th><th>{{ 'subs.colApp' | t }}</th><th>{{ 'subs.devicesLimit' | t }}</th></tr></thead>
          <tbody>
            @for (a of l?.accounts || []; track a.panel_id) {
              <tr>
                <td>{{ a.panel_id }}</td>
                @if (a.found) {
                  <td>{{ a.status }}</td>
                  <td class="whitespace-nowrap" [class.text-warning]="l?.expire_mismatch">{{ a.expire_at ? i18n.date(a.expire_at) : '—' }}</td>
                  <td class="whitespace-nowrap">{{ bytes(a.used_bytes) }} / {{ a.limit_bytes ? bytes(a.limit_bytes) : '∞' }}</td>
                  <td>{{ bytes(a.lifetime_bytes) }}</td>
                  <td class="whitespace-nowrap">{{ a.online_at ? rel(a.online_at) : ('subs.never' | t) }}@if (a.last_node) { · {{ a.last_node }} }</td>
                  <td class="max-w-48 truncate" [title]="a.user_agent || ''">{{ a.user_agent || '—' }}@if (a.sub_opened_at) { · {{ rel(a.sub_opened_at) }} }</td>
                  <td>{{ a.hwid_limit ?? '—' }}</td>
                } @else { <td colspan="7" class="text-warning">{{ (a.unavailable ? 'subs.panelDown' : 'subs.notInPanel') | t }}</td> }
              </tr>
            } @empty { <tr><td colspan="7" class="opacity-60">…</td></tr> }
          </tbody>
        </table></div>
        @if (l?.panel_expire_expected) { <div class="text-xs opacity-70 mt-1">{{ 'exp.expected' | t }}: {{ i18n.date(l.panel_expire_expected) }} ({{ 'exp.graceNote' | t }})</div> }
        @if (l?.expire_mismatch) {
          <div class="alert alert-warning text-sm mt-2 py-2">⚠️ {{ 'exp.mismatch' | t }}
            @if (auth.can('subscriptions', 'update')) { <button class="btn btn-xs" (click)="syncExpiry(s)">🔄 {{ 'exp.sync' | t }}</button> }</div>
        }

        @if (auth.can('subscriptions', 'update') && s.status !== 'revoked') {
          @if (s.pending_plan) {
            <div class="alert alert-info text-sm mt-4 py-2">🔄 {{ 'pc.pending' | t }} <b>{{ planNameById(s.pending_plan.plan_id) }}</b>
              <button class="btn btn-xs btn-ghost" (click)="cancelPending(s)">✕ {{ 'common.cancel' | t }}</button></div>
          }
          @if (pcF(); as c) {
            <div class="rounded-box border border-info p-3 mt-4 grid gap-2">
              <div class="font-semibold">🔄 {{ 'pc.title' | t }} <span class="font-normal opacity-70">({{ 'pc.now' | t }}: {{ planName(row?.plan) || s.plan_id }})</span></div>
              <label class="form-control"><span class="label-text text-xs">{{ 'pc.to' | t }}</span>
                <select class="select select-bordered select-sm" [(ngModel)]="c.plan_id" (ngModelChange)="loadQuote(s)"><option value="">—</option>@for (p of pcPlans(); track p.id) { @if (p.id !== s.plan_id) { <option [value]="p.id">{{ planName(p) }} — {{ p.price.amount }} {{ p.price.currency }} · {{ p.hwid_limit }} 📱</option> } }</select></label>
              @if (c.q; as q) {
                <div class="text-sm bg-base-200 rounded p-2">
                  <div>{{ q.from_name }} → <b>{{ q.to_name }}</b> · 📱 {{ q.devices.from ?? '—' }} → {{ q.devices.to }} · {{ (q.direction === 'up' ? 'pc.up' : 'pc.down') | t }}</div>
                  @if (q.direction === 'up' && q.amount != null) { <div>{{ 'pc.diff' | t }}: <b>{{ q.amount }} {{ q.currency }}</b> <span class="opacity-70">({{ q.days_left }} {{ 'common.days' | t }} · {{ 'pc.formula' | t }})</span></div> }
                  @if (q.direction === 'up' && q.no_prorate) { <div class="text-warning">{{ 'pc.noProrate' | t }}</div> }
                  @if (q.direction === 'down') { <div class="opacity-80">{{ 'pc.downHelp' | t }}</div> }
                </div>
                <div class="flex flex-wrap gap-3">
                  @if (q.direction === 'up') { <label class="label cursor-pointer gap-2 py-0"><input type="radio" class="radio radio-sm" name="pcmode" value="charge" [(ngModel)]="c.mode" /><span class="label-text">💳 {{ 'pc.mCharge' | t }}</span></label> }
                  <label class="label cursor-pointer gap-2 py-0"><input type="radio" class="radio radio-sm" name="pcmode" value="renewal" [(ngModel)]="c.mode" /><span class="label-text">📅 {{ 'pc.mRenewal' | t }}</span></label>
                  @if (auth.isAdmin()) { <label class="label cursor-pointer gap-2 py-0"><input type="radio" class="radio radio-sm" name="pcmode" value="free" [(ngModel)]="c.mode" /><span class="label-text">🎁 {{ 'pc.mFree' | t }}</span></label> }
                </div>
                @if (c.mode === 'charge') {
                  <div class="grid sm:grid-cols-3 gap-2">
                    <label class="form-control sm:col-span-2"><span class="label-text text-xs">{{ 'pc.method' | t }}</span>
                      <select class="select select-bordered select-sm" [(ngModel)]="c.method_id"><option value="">—</option>@for (m of pcMethods(); track m.id) { <option [value]="m.id">{{ m.names?.es || m.names?.en || m.id }}</option> }</select></label>
                    <label class="form-control"><span class="label-text text-xs">{{ 'pc.amount' | t }} ({{ q.currency }})</span><input type="number" min="0.01" step="0.01" class="input input-bordered input-sm" [placeholder]="q.amount ?? ''" [(ngModel)]="c.amount" /></label>
                  </div>
                  <p class="text-xs opacity-70">{{ 'pc.chargeHelp' | t }}</p>
                }
                @if (c.mode === 'free') { <p class="text-xs opacity-70">{{ 'pc.freeHelp' | t }}</p> }
                @if (c.mode === 'renewal') { <p class="text-xs opacity-70">{{ 'pc.renewalHelp' | t }}</p> }
              }
              <div class="flex gap-2 justify-end"><button class="btn btn-sm" (click)="pcF.set(null)">{{ 'common.cancel' | t }}</button>
                <button class="btn btn-sm btn-primary" [disabled]="!c.q || !c.mode || (c.mode === 'charge' && !c.method_id)" (click)="doPlanChange(s, c)">{{ 'pc.go' | t }}</button></div>
            </div>
          }
          @if (editF(); as e) {
            <div class="rounded-box border border-base-300 p-3 mt-4 grid gap-2 sm:grid-cols-2">
              <div class="sm:col-span-2 font-semibold">✏️ {{ 'subs.edit' | t }}</div>
              <label class="form-control sm:col-span-2"><span class="label-text text-xs">{{ 'subs.label' | t }}</span><input class="input input-bordered input-sm" maxlength="120" [(ngModel)]="e.label" /></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'subs.editDevices' | t }}</span><input type="number" min="0" max="100" class="input input-bordered input-sm" [(ngModel)]="e.hwid_limit" /></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'subs.editGb' | t }}</span><input type="number" min="0" max="100000" class="input input-bordered input-sm" [(ngModel)]="e.traffic_gb" /></label>
              <label class="form-control sm:col-span-2"><span class="label-text text-xs">{{ 'subs.editNote' | t }}</span><input class="input input-bordered input-sm" maxlength="300" [(ngModel)]="e.note" /></label>
              <p class="sm:col-span-2 text-xs opacity-70">{{ 'subs.editHint' | t }}</p>
              <div class="sm:col-span-2 flex gap-2 justify-end"><button class="btn btn-sm" (click)="editF.set(null)">{{ 'common.cancel' | t }}</button><button class="btn btn-sm btn-primary" (click)="saveEdit(e)">{{ 'common.save' | t }}</button></div>
            </div>
          }
          <label class="label cursor-pointer justify-start gap-2 mt-4 py-0 w-fit"><input type="checkbox" class="checkbox checkbox-sm" [checked]="notifyClient()" (change)="notifyClient.set(!notifyClient())" /><span class="label-text text-sm">🔔 {{ 'subs.notifyClient' | t }}</span></label>
          <div class="flex flex-wrap gap-2 mt-2 items-center">
            @if (!editF()) { <button class="btn btn-sm" (click)="openEdit(s)">✏️ {{ 'subs.edit' | t }}</button> }
            @if (!pcF()) { <button class="btn btn-sm btn-info btn-outline" (click)="openPlanChange(s)">🔄 {{ 'pc.btn' | t }}</button> }
            @if (s.status === 'active') { <button class="btn btn-sm btn-warning" (click)="doAction('suspend')">{{ 'subs.suspend' | t }}</button> }
            @else { <button class="btn btn-sm btn-success" (click)="doAction('resume')">{{ 'subs.resume' | t }}</button> }
            <div class="join"><input class="input input-bordered input-sm join-item w-20" type="number" min="1" max="3650" [(ngModel)]="days" /><button class="btn btn-sm join-item" (click)="extend()">{{ 'subs.extend' | t }} ({{ 'common.days' | t }})</button></div>
            <div class="join" [title]="'subs.creditHint' | t"><input class="input input-bordered input-sm join-item w-16" type="number" min="1" max="60" [(ngModel)]="creditDays" /><input class="input input-bordered input-sm join-item w-40" maxlength="300" [placeholder]="'subs.creditNote' | t" [(ngModel)]="creditNote" /><button class="btn btn-sm btn-warning btn-outline join-item" (click)="credit()">🧾 {{ 'subs.credit' | t }}</button></div>
            @if (auth.can('remnawave', 'update')) { <button class="btn btn-sm" (click)="confirmDo('reset-traffic')">{{ 'subs.resetTraffic' | t }}</button> }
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

        @if (auth.can('subscriptions', 'delete')) {
          <div class="mt-5 border border-error/40 rounded-box p-3">
            <div class="font-semibold text-error mb-1">{{ 'subs.danger' | t }}</div>
            @if (!delOpen()) { <button class="btn btn-sm btn-error btn-outline" (click)="delOpen.set(true)">{{ 'subs.delete' | t }}</button> }
            @else {
              <p class="text-sm mb-2">{{ 'subs.deleteWarn' | t }}</p>
              <label class="form-control mb-2"><span class="label-text text-xs">{{ 'subs.deleteType' | t }} <b class="mono">{{ 'subs.deleteWord' | t }}</b></span>
                <input class="input input-bordered input-sm w-60" [ngModel]="delText()" (ngModelChange)="delText.set($event)" /></label>
              @if (delFailed().length) {
                <div class="alert alert-error text-sm mb-2 py-2 block">{{ 'subs.deleteFailed' | t }}
                  @for (r of delFailed(); track r.panel_id) { <div class="mono text-xs">{{ r.panel_id }}: {{ r.error }}</div> }</div>
              }
              <div class="flex flex-wrap gap-2">
                <button class="btn btn-sm" (click)="cancelDelete()">{{ 'common.cancel' | t }}</button>
                <button class="btn btn-sm btn-error" [disabled]="!delReady()" (click)="remove(false)">{{ 'subs.deleteConfirm' | t }}</button>
                @if (delFailed().length) { <button class="btn btn-sm btn-error btn-outline" [disabled]="!delReady()" (click)="remove(true)">{{ 'subs.deleteForce' | t }}</button> }
              </div>
            }
          </div>
        }
        <div class="modal-action"><button class="btn" (click)="closeDetail()">{{ 'common.close' | t }}</button></div>
      </div></div>
    }`,
})
export class Subscriptions implements OnInit, OnDestroy {
  private api = inject(Api); private ui = inject(LoadingService);
  act = inject(Act); auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS;
  statusKeys = ['active', 'grace', 'expired', 'suspended', 'revoked'];
  list = signal<any[]>([]); d = signal<any>(null); hwid = signal<any[]>([]); sync = signal<any[]>([]);
  live = signal<Record<string, any>>({}); livePanels = signal<any[]>([]); liveAt = signal<string>(''); liveError = signal(false); paused = signal(false);
  q = signal(''); fStatus = signal('');
  delOpen = signal(false); delText = signal(''); delFailed = signal<any[]>([]);
  newOpen = signal(false); plans = signal<any[]>([]); clients = signal<any[]>([]);
  acc = signal<any>(null); accLang = signal<string>(''); sending = signal(false);
  readonly channelList = ['telegram', 'email', 'whatsapp'] as const;
  readonly sendKey: Record<string, string> = { telegram: 'acc.sendTelegram', email: 'acc.sendEmail', whatsapp: 'acc.sendWhatsapp' };
  days = 30; creditDays = 7; creditNote = ''; nf: any = { plan_id: '', client_id: '', label: '', language: 'es' };
  private timer: ReturnType<typeof setInterval> | null = null;
  private now = signal(Date.now());

  byId = computed(() => Object.fromEntries(this.list().map((s) => [s.id, s])));
  panelErrors = computed(() => this.livePanels().filter((p) => !p.ok));
  delReady = computed(() => this.delText().trim().toUpperCase() === this.i18n.t('subs.deleteWord').toUpperCase());
  shownList = computed(() => {
    const q = this.q().trim().toLowerCase(); const st = this.fStatus(); const live = this.live(); this.now();
    return this.list().filter((s) => {
      if (st === 'online' ? !this.isOnline(live[s.id]) : st && this.shown(s) !== st) return false;
      if (!q) return true;
      const c = s.client || {};
      return [s.label, s.id, s.token_prefix, s.plan_id, c.name, c.telegram_username, c.whatsapp, c.email, live[s.id]?.user_agent].some((x) => String(x || '').toLowerCase().includes(q));
    });
  });

  // En gracia/vencida se muestra aparte aunque el estado guardado siga "active" (el servicio aún funciona durante la gracia).
  shown = (s: any) => (s.status === 'active' && (s.phase === 'grace' || s.phase === 'expired') ? (s.phase === 'grace' ? 'grace' : 'expired') : s.status);
  badgeCls = (s: any) => ({ active: 'badge-success', grace: 'badge-warning', expired: 'badge-error', revoked: 'badge-error' } as Record<string, string>)[this.shown(s)] ?? 'badge-warning';
  isOnline = (l: any) => !!l?.online_at && this.now() - new Date(l.online_at).getTime() < ONLINE_MS;
  // Estado en Remnawave distinto del nuestro (p. ej. LIMITED por cuota o EXPIRED): vale la pena verlo.
  panelMismatch = (s: any, l: any) => {
    const st = [...new Set((l?.accounts || []).filter((a: any) => a.found).map((a: any) => a.status))] as string[];
    const expected = s.status === 'active' ? 'ACTIVE' : 'DISABLED';
    return st.filter((x) => x && x !== expected).join(', ');
  };
  pct = (l: any) => (l?.limit_bytes ? Math.min(100, Math.round((l.used_bytes / l.limit_bytes) * 100)) : 0);
  bytes = (n: number) => {
    const v = Number(n || 0);
    if (v >= GB) return `${(v / GB).toFixed(v >= 10 * GB ? 0 : 1)} GB`;
    if (v >= 1024 ** 2) return `${(v / 1024 ** 2).toFixed(0)} MB`;
    return v ? `${(v / 1024).toFixed(0)} KB` : '0';
  };
  rel = (iso: string | null | undefined) => {
    if (!iso) return '—';
    const diff = (new Date(iso).getTime() - this.now()) / 1000; const a = Math.abs(diff);
    const f = new Intl.RelativeTimeFormat(this.i18n.lang(), { numeric: 'auto' });
    if (a < 60) return f.format(Math.round(diff), 'second');
    if (a < 3600) return f.format(Math.round(diff / 60), 'minute');
    if (a < 86400) return f.format(Math.round(diff / 3600), 'hour');
    return f.format(Math.round(diff / 86400), 'day');
  };
  clock = (iso: string) => new Date(iso).toLocaleTimeString(this.i18n.lang());
  appName = (ua: string) => String(ua || '').split(/[\s(]/)[0] || '—';
  contact = (c: any) => [c?.telegram_username ? '@' + c.telegram_username : '', c?.whatsapp || '', c?.email || ''].filter(Boolean).join(' · ') || '—';
  planName = (p: any) => (p ? p.names?.[this.i18n.lang()] || p.names?.es || p.names?.en || p.id : '');

  private route = inject(ActivatedRoute);
  ngOnInit() {
    this.load(); this.loadLive();
    const open = this.route.snapshot.queryParamMap.get('open'); // desde la ficha del cliente
    if (open) this.openDetail(open);
    // Tiempo real: datos de los paneles cada 15 s mientras la pestaña está visible (el backend los guarda 10 s).
    this.timer = setInterval(() => { this.now.set(Date.now()); if (!this.paused() && !document.hidden) this.loadLive(); }, LIVE_MS);
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); }
  togglePause() { this.paused.update((v) => !v); if (!this.paused()) this.loadLive(true); }
  hm = (v: any) => (v ? new Date(v).toLocaleTimeString(this.i18n.lang(), { hour: '2-digit', minute: '2-digit' }) : '');
  async syncExpiry(s: any) {
    const r: any = await this.act.run(() => this.api.post(`/api/subscriptions/${s.id}/sync-expiry`, {}), 'common.saved');
    if (r) { if (r.failed) alert(this.i18n.t('ses.panelFailed')); await this.loadLive(true); }
  }
  async refreshAll() { await this.load(); await this.loadLive(true); }
  async load() { const r = await this.act.run(() => this.api.get('/api/subscriptions')); if (r) this.list.set(r.subscriptions); }
  // En segundo plano: sin barra de carga ni avisos; si falla, el punto se pone rojo.
  async loadLive(fresh = false) {
    try {
      const r: any = await this.api.get('/api/subscriptions/live', { fresh: fresh ? '1' : undefined });
      this.live.set(r.subs || {}); this.livePanels.set(r.panels || []); this.liveAt.set(r.at); this.liveError.set(false); this.now.set(Date.now());
    } catch { this.liveError.set(true); }
  }

  // ---- Alta manual con motivo (venta / prueba / cortesía / compensación / reposición) ----
  reasons = ['sale', 'trial', 'courtesy', 'compensation', 'replacement'];
  payments = signal<any[]>([]);
  selPlan = () => this.plans().find((p: any) => p.id === this.nf.plan_id) || null;
  needsNote = () => ['courtesy', 'compensation', 'replacement'].includes(this.nf.reason);
  async toggleNoExpiry(s: any, e: Event) {
    const on = (e.target as HTMLInputElement).checked;
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${s.id}/no-expiry`, { on }), 'common.saved');
    if (r) { await this.refreshAll(); await this.openDetail(s.id); } else (e.target as HTMLInputElement).checked = !on;
  }
  expiryPreview = () => { if (this.nf.no_expiry && this.nf.reason === 'courtesy') return '♾'; const d = Number(this.nf.days || this.selPlan()?.duration_days || 0); return d > 0 ? this.i18n.day(new Date(Date.now() + d * 864e5)) : ''; };
  canCreate = () => !!this.nf.plan_id && !!this.nf.reason && (this.nf.reason !== 'sale' || !!this.nf.payment_id) && (!this.needsNote() || String(this.nf.note || '').trim().length >= 3);
  toggleSend(c: string) { this.nf.send = this.nf.send.includes(c) ? this.nf.send.filter((x: string) => x !== c) : [...this.nf.send, c]; }
  async loadPayments() {
    if (this.nf.reason !== 'sale') { this.payments.set([]); this.nf.payment_id = ''; return; }
    try { const r: any = await this.api.get('/api/linkable-payments', { client_id: this.nf.client_id || undefined }); this.payments.set(r.payments || []); } catch { this.payments.set([]); }
  }
  async openNew() {
    this.nf = { reason: '', no_expiry: false, plan_id: '', client_id: '', label: '', language: this.i18n.lang(), days: '', hwid_limit: '', traffic_gb: '', note: '', payment_id: '', send: ['telegram', 'email'] };
    const p = await this.act.run(() => this.api.get('/api/plans'));
    if (!p) return;
    this.plans.set(p.plans.filter((x: any) => x.active));
    if (this.auth.can('clients')) { const c = await this.act.run(() => this.api.get('/api/clients')); this.clients.set(c ? c.clients : []); } else this.clients.set([]);
    this.newOpen.set(true);
  }
  async provision() {
    const n = this.nf, num = (v: any) => (v === '' || v == null ? undefined : Number(v));
    const b = { reason: n.reason, plan_id: n.plan_id, client_id: n.client_id || undefined, label: n.label || undefined, language: n.language, note: n.note || undefined,
      payment_id: n.reason === 'sale' ? n.payment_id : undefined, days: n.no_expiry && n.reason === 'courtesy' ? undefined : num(n.days), hwid_limit: num(n.hwid_limit), traffic_gb: num(n.traffic_gb),
      ...(n.no_expiry && n.reason === 'courtesy' ? { no_expiry: true } : {}) };
    const send = [...n.send];
    const win = send.includes('whatsapp') && n.client_id ? window.open('', '_blank') : null; // antes de esperar: si no, el navegador la bloquea
    const r = await this.act.run(() => this.api.post('/api/subscriptions/provision', b), 'common.saved');
    if (!r) { win?.close(); return; }
    // Se abre igual que desde la lista: con el QR, los botones de envío y los dispositivos cargados.
    this.newOpen.set(false); await this.refreshAll(); await this.openDetail(r.subscription.id);
    // Enviar el acceso por los canales elegidos (los que el cliente no tenga se saltan).
    if (n.client_id) for (const c of send) {
      try {
        const x: any = await this.api.post(`/api/subscriptions/${r.subscription.id}/send`, { channel: c, lang: n.language });
        if (c === 'whatsapp') { if (x?.wa_url) { if (win) win.location.href = x.wa_url; else window.open(x.wa_url, '_blank'); } else win?.close(); }
      } catch { if (c === 'whatsapp') win?.close(); }
    } else win?.close();
  }
  async openDetail(id: string) {
    this.sync.set([]); this.hwid.set([]); this.cancelDelete(); this.acc.set(null); this.accLang.set('');
    const r = await this.act.run(() => this.api.get(`/api/subscriptions/${id}`));
    if (!r) return;
    this.d.set(r.subscription);
    this.loadAccess(id);
    const h = await this.act.run(() => this.api.get(`/api/subscriptions/${id}/hwid`));
    this.hwid.set(h ? h.panels : []);
  }
  closeDetail() { this.d.set(null); this.acc.set(null); this.cancelDelete(); this.editF.set(null); }

  // --- Acceso del cliente ---
  ch = (c: string) => this.acc()?.channels?.[c] || { ok: false };
  reason = (c: string) => { const x = this.ch(c); return x.ok ? (x.to || '') : x.reason ? this.i18n.t('acc.reason.' + x.reason) : ''; };
  // QR, enlace y mensaje en el idioma elegido (por defecto, el del cliente). En segundo plano: el detalle ya está abierto.
  async loadAccess(id: string, lang?: string) {
    try {
      const r: any = await this.api.get(`/api/subscriptions/${id}/access`, { lang: lang || undefined });
      if (this.d()?.id === id) { this.acc.set(r); this.accLang.set(r.lang); }
    } catch { if (this.d()?.id === id) this.acc.set(null); }
  }
  setAccLang(l: string) { this.accLang.set(l); this.loadAccess(this.d().id, l); }
  downloadQr() {
    const a = document.createElement('a'); a.href = this.acc().qr;
    a.download = `qr-${(this.d()?.label || this.d()?.id || 'vpn').replace(/[^\w.-]+/g, '_')}.png`; a.click();
  }
  async send(c: 'telegram' | 'email' | 'whatsapp') {
    const id = this.d().id;
    // WhatsApp: se abre la pestaña antes de esperar al servidor para que el navegador no la bloquee.
    const win = c === 'whatsapp' ? window.open('', '_blank') : null;
    this.sending.set(true);
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${id}/send`, { channel: c, lang: this.accLang() || undefined }));
    this.sending.set(false);
    if (!r) { win?.close(); return; }
    if (c === 'whatsapp' && r.wa_url) {
      if (win) win.location.href = r.wa_url; else window.open(r.wa_url, '_blank');
      this.ui.success(this.i18n.t('acc.waOpened'));
    } else { win?.close(); this.ui.success(this.i18n.t('acc.queued')); } // con el bot de WhatsApp activo también va por la cola
  }
  // Regenerar: enlace nuevo + credenciales nuevas en los paneles. El viejo deja de dar servidores al instante.
  async regenerate() {
    if (!confirm(this.i18n.t('acc.regenAsk'))) return;
    const id = this.d().id;
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${id}/regenerate`));
    if (!r) return;
    this.sync.set(r.panel_sync || []);
    this.d.set({ ...this.d(), ...r.subscription });
    const failed = (r.panel_sync || []).some((x: any) => !x.ok && !x.skipped);
    if (failed) this.ui.warn(this.i18n.t('acc.regenPartial')); else this.ui.success(this.i18n.t('acc.regenDone'));
    await this.loadAccess(id, this.accLang());
    await this.load(); this.loadLive(true);
  }
  cancelDelete() { this.delOpen.set(false); this.delText.set(''); this.delFailed.set([]); }
  private async refreshOne(s: any) { const keep = this.d()?.url; this.d.set({ ...this.d(), ...s, url: keep }); await this.load(); this.loadLive(true); }
  notifyClient = signal(true); editF = signal<any>(null);
  // ---- Cambiar de plan (mismo enlace): subir cobrando la diferencia, bajar al renovar o sin cobro (admin) ----
  pcF = signal<any>(null); pcPlans = signal<any[]>([]); pcMethods = signal<any[]>([]);
  planNameById = (id: string) => this.planName(this.pcPlans().find((p) => p.id === id)) || id;
  async openPlanChange(s: any) {
    const [p, m] = await Promise.all([this.api.get('/api/plans').catch(() => null), this.api.get('/api/payment-methods').catch(() => null)]);
    this.pcPlans.set(((p && p.plans) || []).filter((x: any) => x.active));
    this.pcMethods.set(((m && m.methods) || []).filter((x: any) => x.active && ['bank_transfer', 'card', 'mobile_wallet', 'cash', 'crypto_wallet', 'binance_pay', 'bybit_pay', 'sbp', 'other'].includes(x.type)));
    this.pcF.set({ plan_id: '', mode: '', method_id: '', amount: '', q: null });
  }
  async loadQuote(s: any) {
    const c = this.pcF(); if (!c || !c.plan_id) { this.pcF.set({ ...c, q: null }); return; }
    const q = await this.act.run(() => this.api.get(`/api/subscriptions/${s.id}/plan-quote`, { plan_id: c.plan_id }));
    this.pcF.set({ ...c, q, mode: q ? (q.direction === 'up' ? 'charge' : 'renewal') : '', amount: '' });
  }
  async doPlanChange(s: any, c: any) {
    const body: any = { plan_id: c.plan_id, mode: c.mode, notify: this.notifyClient() };
    if (c.mode === 'charge') { body.method_id = c.method_id; if (c.amount !== '' && c.amount != null) { body.amount = Number(c.amount); body.currency = c.q.currency; } }
    const r: any = await this.act.run(() => this.api.post(`/api/subscriptions/${s.id}/change-plan`, body), c.mode === 'charge' ? 'pc.charged' : 'common.saved');
    if (!r) return;
    this.pcF.set(null);
    if (r.over) alert(this.i18n.t('pc.over').replace('{n}', String(r.devices)));
    if (r.panel_failed) alert(this.i18n.t('ses.panelFailed'));
    await this.refreshAll(); await this.openDetail(s.id);
  }
  async cancelPending(s: any) {
    const r = await this.act.run(() => this.api.delete(`/api/subscriptions/${s.id}/pending-plan`), 'common.saved');
    if (r) { await this.refreshAll(); await this.openDetail(s.id); }
  }
  openEdit(s: any) { this.editF.set({ label: s.label || '', hwid_limit: s.limits?.hwid_limit ?? '', traffic_gb: s.limits?.traffic_gb ?? '', note: s.admin_note || '' }); }
  async saveEdit(e: any) {
    const num = (v: any) => (v === '' || v == null ? undefined : Number(v));
    const r = await this.act.run(() => this.api.patch(`/api/subscriptions/${this.d().id}/edit`, { label: e.label, hwid_limit: num(e.hwid_limit), traffic_gb: num(e.traffic_gb), note: e.note, notify: this.notifyClient() }), 'common.saved');
    if (r) { this.editF.set(null); this.sync.set(r.panel_sync || []); await this.refreshOne(r.subscription); }
  }
  async doAction(what: 'suspend' | 'resume') {
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/${what}`, { notify: this.notifyClient() }), 'common.saved');
    if (r) { this.sync.set(r.panel_sync || []); await this.refreshOne(r.subscription); }
  }
  async extend() {
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/extend`, { days: Number(this.days), notify: this.notifyClient() }), 'common.saved');
    if (r) { this.sync.set(r.panel_sync || []); await this.refreshOne(r.subscription); }
  }
  async credit() {
    if (!confirm(this.i18n.t('subs.creditHint'))) return;
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/credit`, { days: Number(this.creditDays), note: this.creditNote }), 'common.saved');
    if (r) { this.creditNote = ''; this.sync.set(r.panel_sync || []); await this.refreshOne(r.subscription); }
  }
  async confirmDo(what: 'reset-traffic') {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.post(`/api/subscriptions/${this.d().id}/${what}`, { notify: this.notifyClient() }), 'common.saved');
    if (r) { this.sync.set(r.panel_sync || []); this.loadLive(true); }
  }
  async removeHwid(panel: string, hwid: string) {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/subscriptions/${this.d().id}/hwid/${encodeURIComponent(panel)}/${encodeURIComponent(hwid)}`), 'common.saved');
    if (r) { const h = await this.act.run(() => this.api.get(`/api/subscriptions/${this.d().id}/hwid`)); if (h) this.hwid.set(h.panels); }
  }
  // Eliminar: si algún servidor falla, el backend no borra nada (409) y se ofrece borrar solo nuestra copia.
  async remove(force: boolean) {
    const id = this.d().id;
    const r: any = await this.act.run(async () => {
      try { return await this.api.delete(`/api/subscriptions/${id}${force ? '?force=1' : ''}`); }
      catch (e) { if (e instanceof ApiError && e.status === 409) return { conflict: e.body }; throw e; }
    });
    if (!r) return;
    if (r.conflict) { this.delFailed.set((r.conflict.panel_sync || []).filter((x: any) => !x.ok)); return; }
    this.ui.success(this.i18n.t('subs.deleted'));
    this.closeDetail(); await this.refreshAll();
  }
}
