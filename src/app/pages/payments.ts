import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DecimalPipe } from '@angular/common';
import { Attention } from '../core/attention';
import { Realtime } from '../core/realtime';
import { Subscription } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { LoadingService } from '../shared/loading.service';
import { I18n, TPipe } from '../i18n/i18n';

const BADGE: Record<string, string> = { pending: 'badge-ghost', verifying: 'badge-warning', paid: 'badge-success', rejected: 'badge-error', expired: 'badge-neutral' };
const FBADGE: Record<string, string> = { none: 'badge-warning', processing: 'badge-info', failed: 'badge-error', done: 'badge-success' };
const REFRESH_MS = 20000;
const STATES = ['pending', 'verifying', 'paid', 'rejected', 'expired'];
const blank = () => ({ client_id: '', plan_id: '', country: '', method_id: '', subscription_id: '', renew_mode: 'new', reference: '', already_paid: false, cash: false, cash_note: '', custom: false, amount: '', currency: 'RUB', days: '', hwid_limit: '', traffic_gb: '' });

@Component({
  selector: 'app-payments',
  imports: [FormsModule, TPipe, DecimalPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">{{ 'pay.title' | t }}</h1>
      <select class="select select-bordered select-sm" [ngModel]="state()" (ngModelChange)="state.set($event)" [attr.aria-label]="'common.status' | t">
        <option value="">{{ 'common.all' | t }}</option>@for (s of states; track s) { <option [value]="s">{{ 'st.' + s | t }}</option> }
      </select>
      <input class="input input-bordered input-sm w-44" [placeholder]="'common.search' | t" [ngModel]="q()" (ngModelChange)="q.set($event)" />
      <button class="btn btn-sm" [class.btn-warning]="state() === 'verifying'" (click)="state.set(state() === 'verifying' ? '' : 'verifying')">{{ 'pay.attention' | t }} <span class="badge badge-sm">{{ pending() }}</span></button>
      <button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button>
      @if (canPolicy()) { <button class="btn btn-sm" (click)="openPolicy()">⚙️ {{ 'pol.btn' | t }}</button> }
      @if (canNew()) { <button class="btn btn-primary btn-sm" (click)="openNew()">+ {{ 'pay.new' | t }}</button> }
    </div>

    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th>{{ 'pay.created' | t }}</th><th>{{ 'pay.client' | t }}</th><th>{{ 'pay.plan' | t }}</th><th>{{ 'pay.amount' | t }}</th><th>{{ 'pay.method' | t }}</th><th>{{ 'common.status' | t }}</th></tr></thead>
        <tbody>
          @for (p of shown(); track p.id) {
            <tr class="hover cursor-pointer" (click)="detail.set(p); reason.set(''); rejecting.set(false)">
              <td class="whitespace-nowrap text-xs">{{ i18n.date(p.createdAt) }}</td>
              <td>{{ p.client?.name || clientName(p.client_id) }}<div class="text-xs opacity-60">{{ who(p) }}</div><div class="text-xs opacity-60">{{ p.country }} · {{ p.source }}</div></td>
              <td>{{ nm(p.plan_snapshot?.names) || p.plan_id }}@if (p.plan_snapshot?.duration_days) { <span class="opacity-60"> · {{ p.plan_snapshot.duration_days }} d</span> }@if (p.period?.from) { <div class="text-xs opacity-70 whitespace-nowrap">📅 {{ i18n.day(p.period.from) }} → {{ i18n.day(p.period.to) }}</div> }</td>
              <td class="whitespace-nowrap font-medium">{{ p.amount }} {{ p.currency }}</td>
              <td>{{ nm(p.method_snapshot?.names) || p.method_id }}@if (p.gateway) { <span class="badge badge-outline badge-xs ms-1">{{ 'meth.automatic' | t }}</span> }</td>
              <td class="whitespace-nowrap"><span class="badge" [class]="badge(p.state_effective)">{{ 'st.' + p.state_effective | t }}</span>
                @if (p.state === 'paid' && p.fulfillment !== 'done') { <span class="badge ms-1" [class]="fbadge(p.fulfillment)">{{ 'ful.' + p.fulfillment | t }}</span> }
                @if (p.review?.alerts?.length) { <span class="badge badge-error badge-sm ms-1" [title]="alertsText(p)">⚠️ {{ p.review.alerts.length }}</span> }
                @if (p.provisional?.state === 'active') { <span class="badge badge-info badge-sm ms-1" [title]="'pay.prov' | t">⏳ {{ p.provisional.tier === 'full' ? ('pay.provFull' | t) : p.provisional.hours + ('pay.provHours' | t) }}</span> }
                @if (p.state_effective === 'verifying') { <div class="text-xs opacity-60 mt-0.5">{{ 'pay.waiting' | t }} {{ waited(p) }}</div> }</td>
            </tr>
          } @empty { <tr><td colspan="6" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (detail(); as p) {
      <div class="modal modal-open" (click)="detail.set(null)"><div class="modal-box max-w-2xl" (click)="$event.stopPropagation()">
        <div class="flex items-center gap-2 mb-3">
          <h3 class="font-bold text-lg grow">{{ p.amount }} {{ p.currency }} · {{ nm(p.plan_snapshot?.names) || p.plan_id }}</h3>
          <span class="badge" [class]="badge(p.state_effective)">{{ 'st.' + p.state_effective | t }}</span>
        </div>
        <dl class="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
          <dt class="opacity-60">{{ 'pay.client' | t }}</dt><dd>{{ p.client?.name || clientName(p.client_id) }}<div class="text-xs opacity-60">{{ who(p) }}</div></dd>
          <dt class="opacity-60">{{ 'pay.country' | t }}</dt><dd>{{ p.country }}</dd>
          <dt class="opacity-60">{{ 'pay.method' | t }}</dt><dd>{{ nm(p.method_snapshot?.names) || p.method_id }}</dd>
          @if (p.method_snapshot?.details?.account) { <dt class="opacity-60">{{ 'meth.account' | t }}</dt><dd class="mono break-all">{{ p.method_snapshot.details.account }}</dd> }
          @if (p.reference) { <dt class="opacity-60">{{ 'pay.reference' | t }}</dt><dd class="mono break-all">{{ p.reference }}</dd> }
          @if (p.evidence_file) { <dt class="opacity-60">{{ 'pay.proof' | t }}</dt><dd><a class="link" [href]="'/api/payments/' + p.id + '/proof'" target="_blank" rel="noopener">📎 {{ 'pay.viewProof' | t }} ({{ p.evidence_file.mime === 'application/pdf' ? 'PDF' : 'img' }}, {{ (p.evidence_file.size / 1024) | number: '1.0-0' }} KB)</a></dd> }
          @if (p.evidence_url) { <dt class="opacity-60">{{ 'pay.evidence' | t }}</dt><dd><a class="link" [href]="p.evidence_url" target="_blank" rel="noopener noreferrer">{{ p.evidence_url }}</a></dd> }
          @if (p.review?.alerts?.length) {
            <dt class="opacity-60">{{ 'pay.alerts' | t }}</dt><dd>@for (a of p.review.alerts; track $index) { <div class="text-error">⚠️ {{ 'pay.al.' + a.code | t }}@if (a.payment_id) { <span class="mono text-xs"> · {{ a.payment_id.slice(0, 8) }}</span> }@if (a.same_client === false) { <span class="text-xs"> ({{ 'pay.otherClient' | t }})</span> }@if (a.same_client === true) { <span class="text-xs opacity-70"> ({{ 'pay.sameClient' | t }})</span> }</div> }</dd>
          }
          @if (p.provisional) {
            <dt class="opacity-60">{{ 'pay.prov' | t }}</dt><dd>{{ p.provisional.tier === 'full' ? ('pay.provFull' | t) : ('pay.provTrial' | t) + ': ' + p.provisional.hours + ' ' + ('pay.provHours' | t) + ' · ' + p.provisional.devices + ' ' + ('pay.provDevices' | t) }}
              <span class="badge badge-sm ms-1" [class.badge-info]="p.provisional.state === 'active'" [class.badge-success]="p.provisional.state === 'confirmed'" [class.badge-error]="p.provisional.state === 'revoked'">{{ 'pay.prov.' + p.provisional.state | t }}</span>
              <div class="text-xs opacity-60">{{ i18n.date(p.provisional.at) }}</div></dd>
          }
          @if (p.provisional_error && !p.provisional) { <dt class="opacity-60">{{ 'pay.prov' | t }}</dt><dd class="text-warning text-xs">{{ 'pay.provError' | t }}: {{ p.provisional_error }}</dd> }
          @if (p.client?.proof_rejections) { <dt class="opacity-60">{{ 'pay.rejections' | t }}</dt><dd class="text-warning">{{ p.client.proof_rejections }}</dd> }
          @if ((p.reference || p.evidence_file?.sha256) && (p.state === 'verifying' || p.state === 'paid' || p.state === 'rejected') && !p.gateway) {
            <dt class="opacity-60">{{ 'pay.proofReceipt' | t }}</dt><dd><a class="btn btn-xs" [href]="'/api/receipts/proof/' + p.id + '/pdf'">📄 {{ 'pay.proofReceiptDl' | t }}</a></dd>
          }
          @if (p.gateway?.url) { <dt class="opacity-60">{{ 'pay.gatewayLink' | t }}</dt><dd><a class="link break-all" [href]="p.gateway.url" target="_blank" rel="noopener noreferrer">{{ p.gateway.provider }}</a></dd> }
          @if (p.renew_mode === 'upgrade') { <dt class="opacity-60">{{ 'pay.mode' | t }}</dt><dd>⬆️ {{ 'pc.payMode' | t }}@if (p.upgrade) { <span class="opacity-70"> · {{ p.upgrade.from_plan }} → {{ p.upgrade.to_plan }} · {{ p.upgrade.days_left }} {{ 'common.days' | t }}</span> }</dd> }
          @if (p.renew_mode === 'keep' || p.renew_mode === 'replace') { <dt class="opacity-60">{{ 'pay.mode' | t }}</dt><dd>{{ (p.renew_mode === 'keep' ? 'pay.modeKeep' : 'pay.modeReplace') | t }}@if (p.replaces_subscription_id) { <span class="opacity-60"> · {{ 'pay.replaces' | t }} <span class="mono">{{ p.replaces_subscription_id.slice(0, 8) }}</span></span> }</dd> }
          @if (p.period?.from || p.coverage) {
            @let cv = p.period?.from ? p.period : p.coverage;
            <dt class="opacity-60">{{ (p.period?.from ? 'pay.period' : 'pay.coverage') | t }}</dt>
            <dd><b>{{ i18n.day(cv.from) }} → {{ i18n.day(cv.to) }}</b>
              @if (cv.reason) { <div class="text-xs opacity-70">{{ 'pay.cov.' + cv.reason | t }}</div> }
              @if (cv.used_days > 0) { <div class="text-xs text-warning">{{ i18n.t('pay.usedDays').replace('{n}', '' + cv.used_days) }}</div> }</dd>
          }
          @if (p.received?.how === 'cash') { <dt class="opacity-60">{{ 'pay.cashBy' | t }}</dt><dd>💵 {{ p.received.by }} · {{ i18n.date(p.received.at) }}@if (p.received.note) { <div class="text-xs opacity-70">{{ p.received.note }}</div> }</dd> }
          @if (p.evidence_by) { <dt class="opacity-60">{{ 'pay.evidenceBy' | t }}</dt><dd>{{ p.evidence_by }}</dd> }
          @if (p.carryover_days) { <dt class="opacity-60">{{ 'pay.carryover' | t }}</dt><dd>+{{ p.carryover_days }} {{ 'common.days' | t }}</dd> }
          @if (p.note) { <dt class="opacity-60">{{ 'clients.notes' | t }}</dt><dd>{{ p.note }}</dd> }
          <dt class="opacity-60">{{ 'pay.created' | t }}</dt><dd>{{ i18n.date(p.createdAt) }}</dd>
          @if (p.paid_at) { <dt class="opacity-60">{{ 'pay.paidAt' | t }}</dt><dd>{{ i18n.date(p.paid_at) }} · {{ p.confirmed_by }}</dd> }
          @if (p.reject_reason) { <dt class="opacity-60">{{ 'pay.reason' | t }}</dt><dd>{{ p.reject_reason }}</dd> }
          @if (p.state === 'paid') {
            <dt class="opacity-60">{{ 'rcpt.title' | t }}</dt><dd><a class="btn btn-xs btn-primary" [href]="'/api/receipts/payment/' + p.id + '/pdf'">📄 {{ 'rcpt.download' | t }}</a></dd>
            <dt class="opacity-60">{{ 'pay.fulfillment' | t }}</dt><dd><span class="badge" [class]="fbadge(p.fulfillment)">{{ 'ful.' + p.fulfillment | t }}</span></dd>
            @if (p.fulfillment_error) { <dt class="opacity-60">{{ 'pay.fulfillError' | t }}</dt><dd class="text-error text-xs break-words">{{ p.fulfillment_error }}</dd> }
          }
          @if (p.subscription_id) { <dt class="opacity-60">{{ 'pay.subscription' | t }}</dt><dd class="mono text-xs">{{ p.subscription_id }}</dd> }
        </dl>
        @if (p.states?.length) {
          <div class="mt-3 text-xs opacity-70"><div class="font-semibold mb-1">{{ 'pay.history' | t }}</div>
            @for (s of p.states; track $index) { <div>{{ i18n.date(s.at) }} — {{ 'st.' + s.state | t }} · {{ s.by }}</div> }</div>
        }
        @if (canEdit() && (p.state === 'pending' || p.state === 'verifying') && !p.gateway) {
          <div class="mt-3 rounded-box bg-base-200 p-3 space-y-2">
            <div class="text-sm font-semibold">{{ 'pay.howPaid' | t }}</div>
            <div class="flex flex-wrap gap-2 items-center">
              <input type="file" class="file-input file-input-bordered file-input-sm grow" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="pickFile($event)" />
              <input class="input input-bordered input-sm w-40" maxlength="200" [placeholder]="'pay.reference' | t" [ngModel]="upRef()" (ngModelChange)="upRef.set($event)" />
              <button class="btn btn-sm" [disabled]="!upFile()" (click)="attach(p)">📎 {{ 'pay.attachBtn' | t }}</button>
            </div>
            <div class="flex flex-wrap gap-2 items-center">
              <input class="input input-bordered input-sm grow" maxlength="300" [placeholder]="'pay.cashNote' | t" [ngModel]="cashNote()" (ngModelChange)="cashNote.set($event)" />
              <button class="btn btn-sm" (click)="cash(p)">{{ 'pay.cashBtn' | t }}</button>
            </div>
          </div>
        }
        @if (rejecting()) {
          <label class="form-control mt-3"><span class="label-text">{{ 'pay.reason' | t }}</span><input class="input input-bordered" maxlength="300" [ngModel]="reason()" (ngModelChange)="reason.set($event)" /></label>
        }
        <div class="modal-action flex-wrap">
          <button class="btn" (click)="detail.set(null)">{{ 'common.close' | t }}</button>
          @if (canEdit() && (p.state === 'pending' || p.state === 'verifying')) {
            @if (rejecting()) { <button class="btn btn-error" (click)="reject(p)">{{ 'pay.reject' | t }}</button> }
            @else { <button class="btn btn-outline btn-error" (click)="rejecting.set(true)">{{ 'pay.reject' | t }}</button> }
            <button class="btn btn-success" (click)="confirmPay(p)">{{ 'pay.confirm' | t }}</button>
          }
          @if (canEdit() && p.state === 'paid' && p.fulfillment !== 'done' && p.fulfillment !== 'processing') { <button class="btn btn-primary" (click)="retry(p)">{{ 'pay.retry' | t }}</button> }
          @if (canEdit() && p.gateway && (p.state === 'pending' || p.state === 'verifying')) { <button class="btn" (click)="gwCheck(p)">🔄 {{ 'pay.gwCheck' | t }}</button> }
        </div>
      </div></div>
    }

    @if (pol(); as po) {
      <div class="modal modal-open" (click)="pol.set(null)"><div class="modal-box max-w-xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-1">{{ 'pol.title' | t }}</h3>
        <p class="text-xs opacity-70 mb-3">{{ 'pol.hint' | t }}</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="label cursor-pointer justify-start gap-2 sm:col-span-2"><input type="checkbox" class="toggle toggle-success toggle-sm" [(ngModel)]="po.enabled" /><span class="label-text">{{ 'pol.enabled' | t }}</span></label>
          <label class="form-control"><span class="label-text">{{ 'pol.newHours' | t }}</span><input type="number" min="1" max="72" class="input input-bordered" [(ngModel)]="po.new_hours" [disabled]="!po.enabled" /></label>
          <label class="form-control"><span class="label-text">{{ 'pol.newDevices' | t }}</span><input type="number" min="1" max="10" class="input input-bordered" [(ngModel)]="po.new_devices" [disabled]="!po.enabled" /></label>
          <label class="label cursor-pointer justify-start gap-2 sm:col-span-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="po.trusted_full" [disabled]="!po.enabled" /><span class="label-text">{{ 'pol.trustedFull' | t }}</span></label>
          <label class="form-control"><span class="label-text">{{ 'pol.maxRej' | t }}</span><input type="number" min="1" max="20" class="input input-bordered" [(ngModel)]="po.max_rejections" /></label>
          <div class="sm:col-span-2"><div class="label-text mb-1">{{ 'pol.requireRef' | t }}</div>
            <div class="flex flex-wrap gap-x-4 gap-y-1">@for (ty of manualTypes; track ty) { <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="po.require_reference.includes(ty)" (change)="toggleIn(po.require_reference, ty)" /><span class="label-text text-sm">{{ 'mt.' + ty | t }}</span></label> }</div></div>
          @if (polMethods().length) {
            <div class="sm:col-span-2"><div class="label-text mb-1">{{ 'pol.disabledMethods' | t }}</div>
              <div class="flex flex-wrap gap-x-4 gap-y-1">@for (m of polMethods(); track m.id) { <label class="label cursor-pointer gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [checked]="po.disabled_methods.includes(m.id)" (change)="toggleIn(po.disabled_methods, m.id)" /><span class="label-text text-sm">{{ nm(m.names) || m.id }}</span></label> }</div></div>
          }
        </div>
        <div class="modal-action"><button class="btn" (click)="pol.set(null)">{{ 'common.cancel' | t }}</button><button class="btn btn-primary" (click)="savePolicy(po)">{{ 'common.save' | t }}</button></div>
      </div></div>
    }

    @if (modal()) {
      <div class="modal modal-open" (click)="modal.set(false)"><div class="modal-box max-w-xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-1">{{ 'pay.new' | t }}</h3>
        <p class="text-xs opacity-70 mb-3">{{ 'pay.registerHint' | t }}</p>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'pay.client' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="f.client_id" (ngModelChange)="f.renew_mode = 'new'; f.subscription_id = ''"><option value="">{{ 'pay.pick' | t }}</option>@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.name }}{{ c.email ? ' · ' + c.email : '' }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'pay.plan' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="f.plan_id"><option value="">{{ 'pay.pick' | t }}</option>@for (p of plans(); track p.id) { <option [value]="p.id">{{ nm(p.names) || p.id }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'pay.country' | t }}</span>
            <input class="input input-bordered uppercase" maxlength="2" placeholder="PE" list="ctry-list" [(ngModel)]="f.country" />
            <datalist id="ctry-list">@for (c of countries(); track c.code) { <option [value]="c.code">{{ c.name }}</option> }</datalist></label>
          <label class="form-control"><span class="label-text">{{ 'pay.method' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="f.method_id"><option value="">{{ 'pay.pick' | t }}</option>@for (m of methodsForCountry(); track m.id) { <option [value]="m.id">{{ nm(m.names) || m.id }}</option> }</select></label>
          @if (subsOfClient().length) {
            <label class="form-control sm:col-span-2"><span class="label-text">{{ 'pay.mode' | t }}</span>
              <select class="select select-bordered" name="renew_mode" [(ngModel)]="f.renew_mode" (ngModelChange)="f.subscription_id = ''">
                <option value="new">{{ 'pay.modeNew' | t }}</option><option value="keep">{{ 'pay.modeKeep' | t }}</option><option value="replace">{{ 'pay.modeReplace' | t }}</option></select></label>
            @if (f.renew_mode !== 'new') {
              <label class="form-control sm:col-span-2"><span class="label-text">{{ 'pay.subscription' | t }}</span>
                <select class="select select-bordered" name="subscription_id" [(ngModel)]="f.subscription_id"><option value="">{{ 'pay.pick' | t }}</option>@for (s of subsOfClient(); track s.id) { <option [value]="s.id">{{ s.label || s.id.slice(0, 8) }} · {{ 'subs.expires' | t }} {{ i18n.day(s.expires_at) }}</option> }</select></label>
            }
          }
          <label class="label cursor-pointer justify-start gap-2 sm:col-span-2 py-0"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="f.custom" /><span class="label-text">{{ 'pay.custom' | t }}</span></label>
          @if (f.custom) {
            <div class="sm:col-span-2 grid gap-2 grid-cols-2 sm:grid-cols-5 rounded-box bg-base-200 p-3">
              <label class="form-control col-span-1"><span class="label-text text-xs">{{ 'pay.customAmount' | t }}</span><input type="number" min="0" step="0.01" class="input input-bordered input-sm" [(ngModel)]="f.amount" /></label>
              <label class="form-control col-span-1"><span class="label-text text-xs">{{ 'pay.customCurrency' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="f.currency">@for (c of currencies; track c) { <option [value]="c">{{ c }}</option> }</select></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'common.days' | t }}</span><input type="number" min="1" class="input input-bordered input-sm" [(ngModel)]="f.days" /></label>
              <label class="form-control"><span class="label-text text-xs">📱</span><input type="number" min="0" class="input input-bordered input-sm" [(ngModel)]="f.hwid_limit" /></label>
              <label class="form-control"><span class="label-text text-xs">GB</span><input type="number" min="0" class="input input-bordered input-sm" [(ngModel)]="f.traffic_gb" /></label>
              <p class="col-span-2 sm:col-span-5 text-xs opacity-70">{{ 'pay.customHint' | t }}</p>
            </div>
          }
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'pay.reference' | t }}</span><input class="input input-bordered" maxlength="200" [(ngModel)]="f.reference" /></label>
          <label class="label cursor-pointer justify-start gap-2 sm:col-span-2"><input type="checkbox" class="toggle toggle-success toggle-sm" [(ngModel)]="f.already_paid" /><span class="label-text">{{ 'pay.alreadyPaid' | t }}</span></label>
          @if (f.already_paid) {
            <div class="sm:col-span-2 rounded-box bg-base-200 p-3 space-y-2">
              <div class="text-sm font-semibold">{{ 'pay.howPaid' | t }}</div>
              <label class="label cursor-pointer justify-start gap-2 py-0"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="f.cash" /><span class="label-text">💵 {{ 'pay.cash' | t }}</span></label>
              @if (f.cash) { <input class="input input-bordered input-sm w-full" maxlength="300" [placeholder]="'pay.cashNote' | t" [(ngModel)]="f.cash_note" /> }
              @else { <label class="form-control"><span class="label-text text-xs">{{ 'pay.attach' | t }}</span><input type="file" class="file-input file-input-bordered file-input-sm w-full" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="pickFile($event)" /></label> }
            </div>
          }
        </div>
        <div class="modal-action"><button class="btn" (click)="modal.set(false)">{{ 'common.cancel' | t }}</button>
          <button class="btn btn-primary" [disabled]="!f.client_id || !f.plan_id || !f.country || !f.method_id || (f.renew_mode !== 'new' && !f.subscription_id)" (click)="create()">{{ 'common.create' | t }}</button></div>
      </div></div>
    }`,
})
export class Payments implements OnInit, OnDestroy {
  private api = inject(Api); private act = inject(Act); private ui = inject(LoadingService);
  auth = inject(Auth); i18n = inject(I18n); private attention = inject(Attention);
  states = STATES;
  pending = computed(() => this.list().filter((p) => p.state_effective === 'verifying').length);
  who = (p: any) => (p.client ? [p.client.telegram_username ? '@' + p.client.telegram_username : '', p.client.telegram_id ? 'TG ' + p.client.telegram_id : '', p.client.whatsapp, p.client.email].filter(Boolean).join(' · ') : '');
  list = signal<any[]>([]); clients = signal<any[]>([]); plans = signal<any[]>([]); methods = signal<any[]>([]); countries = signal<any[]>([]); subs = signal<any[]>([]);
  state = signal(''); q = signal(''); detail = signal<any>(null); modal = signal(false); rejecting = signal(false); reason = signal('');
  f: any = blank();
  canEdit = () => this.auth.can('payments', 'update');
  currencies = ['RUB', 'USD', 'PEN', 'EUR', 'USDT'];
  canPolicy = () => this.auth.can('settings/payment-methods', 'update');
  manualTypes = ['bank_transfer', 'card', 'mobile_wallet', 'cash', 'crypto_wallet', 'binance_pay', 'bybit_pay', 'sbp', 'other'];
  pol = signal<any>(null); polMethods = signal<any[]>([]);
  alertsText = (p: any) => (p.review?.alerts || []).map((a: any) => this.i18n.t('pay.al.' + a.code)).join(' · ');
  /** Tiempo desde que el cliente envió el comprobante (última vez que pasó a «verificando»). */
  waited = (p: any) => {
    const v = [...(p.states || [])].reverse().find((s: any) => s.state === 'verifying');
    const m = Math.max(0, Math.round((Date.now() - new Date((v && v.at) || p.updatedAt).getTime()) / 60000));
    return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`;
  };
  toggleIn(arr: string[], v: string) { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else arr.push(v); }
  async openPolicy() {
    const [r, me] = await this.act.run(() => Promise.all([this.api.get('/api/proof-policy'), this.api.get('/api/payment-methods').catch(() => null)])) || [];
    if (!r) return;
    this.polMethods.set(((me && me.methods) || []).filter((m: any) => this.manualTypes.includes(m.type)));
    this.pol.set({ ...r.policy, require_reference: [...(r.policy.require_reference || [])], disabled_methods: [...(r.policy.disabled_methods || [])] });
  }
  async savePolicy(po: any) {
    const b = { enabled: po.enabled, new_hours: Number(po.new_hours), new_devices: Number(po.new_devices), trusted_full: po.trusted_full, max_rejections: Number(po.max_rejections), require_reference: po.require_reference, disabled_methods: po.disabled_methods };
    const r = await this.act.run(() => this.api.put('/api/proof-policy', b), 'common.saved');
    if (r) this.pol.set(null);
  }
  canNew = () => this.auth.can('payments', 'create') && this.auth.can('clients', 'view') && this.auth.can('settings/plans', 'view') && this.auth.can('settings/payment-methods', 'view');
  badge = (s: string) => BADGE[s] || 'badge-ghost';
  fbadge = (s: string) => FBADGE[s] || 'badge-ghost';
  nm = (o: any) => (o && (o[this.i18n.lang()] || o['en'] || o['es'] || o[Object.keys(o)[0]])) || '';

  private byId = computed(() => new Map(this.clients().map((c: any) => [c.id, c.name])));
  clientName = (id: string) => this.byId().get(id) || (id ? id.slice(0, 8) : '—');
  shown = computed(() => {
    const st = this.state(), q = this.q().trim().toLowerCase();
    return this.list().filter((p) => (!st || p.state_effective === st)
      && (!q || [p.id, p.reference, p.method_id, p.plan_id, this.clientName(p.client_id), p.client?.name, p.client?.telegram_username, p.client?.telegram_id].some((x) => String(x || '').toLowerCase().includes(q))));
  });
  methodsForCountry = () => {
    const c = String(this.f.country || '').toUpperCase();
    return this.methods().filter((m) => m.active && (m.ready !== false) && (!m.countries?.length || m.countries.includes(c)));
  };
  subsOfClient = () => this.subs().filter((s) => s.client_id && s.client_id === this.f.client_id && s.status !== 'revoked');

  async ngOnInit() {
    if (this.auth.can('clients', 'view')) { const r = await this.api.get('/api/clients').catch(() => null); if (r) this.clients.set(r.clients); }
    await this.load();
    this.timer = setInterval(() => this.refresh(), REFRESH_MS);
    // Pagos nuevos o cambios (cliente subió su comprobante, otro admin confirmó): se actualiza al momento.
    this.rtSub = this.rt.events.subscribe((e: any) => { if (e.type === 'payment') this.refresh(); });
  }
  ngOnDestroy() { clearInterval(this.timer); this.rtSub?.unsubscribe(); }
  private rt = inject(Realtime); private rtSub: Subscription | null = null;
  private timer: any;
  async load() {
    const r = await this.act.run(() => this.api.get('/api/payments', { limit: '500' }));
    if (r) this.list.set(r.payments);
    this.attention.refresh();
  }
  /** Actualización silenciosa: no muestra loader ni toca formularios abiertos. */
  private async refresh() {
    if (document.hidden || this.modal() || this.rejecting() || this.pol()) return;
    const r = await this.api.get('/api/payments', { limit: '500' }).catch(() => null);
    if (!r) return;
    this.list.set(r.payments);
    const d = this.detail();
    if (d) { const fresh = r.payments.find((x: any) => x.id === d.id); if (fresh) this.detail.set(fresh); }
    this.attention.refresh();
  }

  upFile = signal<File | null>(null); upRef = signal(''); cashNote = signal('');
  pickFile(ev: Event) { const f = (ev.target as HTMLInputElement).files?.[0] || null; this.upFile.set(f && f.size <= 5 * 1024 * 1024 ? f : null); if (f && f.size > 5 * 1024 * 1024) this.ui.warn('5 MB max'); }
  private async upload(id: string, file: File, ref: string) {
    const q = ref ? `?reference=${encodeURIComponent(ref)}` : '';
    return this.api.upload(`/api/payments/${id}/proof${q}`, file);
  }
  async attach(p: any) {
    const f = this.upFile(); if (!f) return;
    const r = await this.act.run(() => this.upload(p.id, f, this.upRef().trim()), 'common.saved');
    if (r) { this.upFile.set(null); this.upRef.set(''); this.detail.set(r.payment); this.list.update((l) => l.map((x) => (x.id === r.payment.id ? r.payment : x))); }
  }
  async cash(p: any) {
    const r = await this.act.run(() => this.api.post(`/api/payments/${p.id}/cash`, { note: this.cashNote() }), 'common.saved');
    if (r) { this.cashNote.set(''); this.detail.set(r.payment); this.list.update((l) => l.map((x) => (x.id === r.payment.id ? r.payment : x))); }
  }
  async openNew() {
    this.f = blank(); this.upFile.set(null);
    const [pl, me, co, su] = await this.act.run(() => Promise.all([
      this.api.get('/api/plans'), this.api.get('/api/payment-methods'),
      this.auth.can('settings/countries', 'view') ? this.api.get('/api/countries', { active: 'true' }) : Promise.resolve(null),
      this.auth.can('subscriptions', 'view') ? this.api.get('/api/subscriptions') : Promise.resolve(null),
    ])) || [];
    if (!pl) return;
    this.plans.set(pl.plans.filter((p: any) => p.active)); this.methods.set(me.methods);
    this.countries.set(co ? co.countries : []); this.subs.set(su ? su.subscriptions : []);
    this.modal.set(true);
  }
  async create() {
    const { cash, cash_note, custom, amount, currency, days, hwid_limit, traffic_gb, ...rest } = this.f;
    const opt = (v: any) => (v === '' || v == null ? undefined : Number(v));
    const manual = custom ? { amount: opt(amount), currency: amount !== '' ? currency : undefined, days: opt(days), hwid_limit: opt(hwid_limit), traffic_gb: opt(traffic_gb) } : {};
    const file = this.f.already_paid && !cash ? this.upFile() : null;
    const withEvidence = this.f.already_paid && (cash || file);
    const b = { ...rest, country: String(this.f.country).toUpperCase(), renew_mode: this.f.renew_mode, subscription_id: this.f.renew_mode === 'new' ? undefined : this.f.subscription_id, reference: this.f.reference || undefined,
      already_paid: withEvidence ? false : this.f.already_paid, ...manual };
    // Con voucher o efectivo: se crea la orden, se adjunta la evidencia y recién se confirma (así el comprobante firmado la incluye).
    const r = await this.act.run(async () => {
      const c = await this.api.post('/api/payments', b);
      if (!withEvidence) return c;
      const id = c.payment.id;
      if (cash) await this.api.post(`/api/payments/${id}/cash`, { note: cash_note, reference: this.f.reference || '' });
      else await this.upload(id, file!, this.f.reference || '');
      return this.api.post(`/api/payments/${id}/confirm`);
    }, 'common.saved');
    if (!r) return;
    this.upFile.set(null);
    this.modal.set(false); this.warnIfFailed(r.fulfillment);
    this.state.set(''); this.q.set('');
    await this.load();
    const id = r.payment?.id;
    this.detail.set((id && this.list().find((x) => x.id === id)) || r.payment || null);
  }

  private warnIfFailed(f: any) { if (f && f.ok === false) this.ui.warn(`${this.i18n.t('ful.failed')}: ${f.error || ''}`); }
  private async apply(fn: () => Promise<any>) {
    const r = await this.act.run(fn, 'common.saved');
    if (!r) return;
    this.warnIfFailed(r.fulfillment);
    this.detail.set(r.payment); this.rejecting.set(false);
    this.list.update((l) => l.map((x) => (x.id === r.payment.id ? r.payment : x)));
  }
  confirmPay(p: any) { if (!confirm(this.i18n.t('pay.confirmAsk'))) return; return this.apply(() => this.api.post(`/api/payments/${p.id}/confirm`)); }
  reject(p: any) { return this.apply(() => this.api.post(`/api/payments/${p.id}/reject`, { reason: this.reason() })); }
  retry(p: any) { return this.apply(() => this.api.post(`/api/payments/${p.id}/retry`)); }
  gwCheck(p: any) { return this.apply(() => this.api.post(`/api/payments/${p.id}/gateway-check`, {})); }
}
