import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Api, ApiError } from '../core/api';
import { Rt } from '../core/rt';
import { shopUrl } from '../core/session';
import { I18n, TPipe } from '../core/i18n';

const MAX = 5 * 1024 * 1024;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// Un pedido: cuánto y a dónde pagar, subir el comprobante (imagen o PDF) y ver en vivo cuando lo confirman.
@Component({
  selector: 'p-order',
  imports: [RouterLink, FormsModule, TPipe],
  template: `
    <h1 class="text-2xl mb-3">🧾 {{ 'ord.title' | t }}</h1>
    @if (o(); as o) {
      <div class="card bg-base-100 shadow"><div class="card-body gap-4">
        <div class="flex flex-wrap items-start gap-3">
          <div class="grow"><div class="text-lg font-semibold">{{ o.plan_name }}</div><div class="text-xs opacity-60">{{ i18n.date(o.createdAt) }} · #{{ o.id.slice(0, 8) }}</div></div>
          <span class="badge" [class]="cls(o.state_effective)">{{ ('pay.' + o.state_effective) | t }}</span>
        </div>
        <div><div class="text-xs opacity-60">{{ 'ord.amount' | t }}</div><div class="text-3xl font-extrabold">{{ money(o.amount, o.currency) }}</div>
          @if (o.discount) { <div class="text-sm"><span class="line-through opacity-60">{{ money(o.list_amount, o.currency) }}</span> <span class="badge badge-success badge-sm">🎟️ −{{ o.discount.kind === 'percent' ? o.discount.value + '%' : money(o.discount.off, o.currency) }} · {{ ('buy.why.' + o.discount.origin) | t }}</span></div> }</div>

        @if (o.coverage && o.state_effective !== 'rejected' && o.state_effective !== 'expired') {
          <div class="rounded-box border border-base-300 p-3 text-sm">
            <div class="opacity-60 text-xs">{{ (o.state_effective === 'paid' ? 'cov.paid' : 'cov.title') | t }}</div>
            <div class="font-semibold">📅 {{ i18n.day(o.coverage.from) }} → {{ i18n.day(o.coverage.to) }}</div>
            @if (o.coverage.used_days > 0) { <div class="text-xs text-warning mt-1">{{ i18n.t('cov.used').replace('{n}', '' + o.coverage.used_days) }}</div> }
            @if (o.coverage.reason === 'suspended') { <div class="text-xs opacity-70 mt-1">{{ 'cov.suspended' | t }}</div> }
          </div>
        }
        @switch (o.state_effective) {
          @case ('paid') {
            @if (o.fulfillment === 'done') {
              <div class="alert alert-success">✅ {{ 'ord.paid' | t }}</div>
              <a class="btn btn-primary" routerLink="/">{{ 'ord.goVpn' | t }}</a>
              <a class="btn btn-outline" [href]="'/api/portal/orders/' + o.id + '/receipt'">📄 {{ 'rcpt.download' | t }}</a>
              <p class="text-xs opacity-60">🔏 {{ 'rcpt.hint' | t }}</p>
            } @else { <div class="alert alert-info"><span class="loading loading-spinner loading-sm"></span> {{ 'ord.processing' | t }}</div> }
          }
          @case ('rejected') {
            <div class="alert alert-error"><div><b>{{ 'ord.rejected' | t }}</b>@if (o.reject_reason) { <div class="text-sm">{{ i18n.t('ord.reason').replace('{r}', o.reject_reason) }}</div> }</div></div>
            <a class="btn" [href]="shop">{{ 'pay.newBuy' | t }}</a>
          }
          @case ('expired') { <div class="alert alert-warning">{{ 'ord.expired' | t }}</div><a class="btn" [href]="shop">{{ 'pay.newBuy' | t }}</a> }
          @default {
            <div class="rounded-box bg-base-200 p-4 space-y-2">
              <div class="font-semibold">💳 {{ i18n.t('ord.payTo').replace('{method}', o.method.name) }}</div>
              @for (d of details(o); track d.k) {
                <div class="flex items-center gap-2 text-sm"><span class="opacity-60 w-36 shrink-0">{{ label(d.k) }}</span><span class="mono grow">{{ d.v }}</span>
                  <button class="btn btn-xs" (click)="copy(d.v)">{{ 'ord.copy' | t }}</button></div>
              }
              @if (o.method.instructions) { <div class="text-sm whitespace-pre-line"><span class="opacity-60">{{ 'ord.instructions' | t }}:</span> {{ o.method.instructions }}</div> }
              @if (o.expires_at) { <div class="text-xs opacity-60">{{ 'ord.expires' | t }}: {{ i18n.date(o.expires_at) }}</div> }
            </div>
            @if (o.automatic) {
              @if (o.payment_url) { <a class="btn btn-primary" [href]="o.payment_url" target="_blank" rel="noopener">{{ 'ord.payNow' | t }}</a> }
              <p class="text-xs opacity-70">{{ 'ord.autoNote' | t }}</p>
            } @else {
              @if (o.state_effective === 'verifying') { <div class="alert alert-info text-sm">⏳ {{ 'ord.sent' | t }}</div> }
              @if (o.provisional; as pv) {
                <div class="alert alert-success text-sm"><div>
                  <b>🟢 {{ (pv.tier === 'full' ? 'prov.full' : 'prov.trial') | t }}</b>
                  <div>{{ 'prov.until' | t }} {{ i18n.date(pv.expires_at) }}@if (pv.devices) { · {{ i18n.t('prov.devices').replace('{n}', '' + pv.devices) }} }</div>
                  <div class="text-xs opacity-80">{{ 'prov.note' | t }}</div>
                </div></div>
                @if (pv.mode !== 'keep') { <a class="btn btn-primary" routerLink="/">{{ 'ord.goVpn' | t }}</a> }
              }
              @if (o.proof_receipt) { <a class="btn btn-outline btn-sm" [href]="'/api/portal/orders/' + o.id + '/receipt?kind=proof'">📄 {{ 'prov.receipt' | t }}</a> }
              <div class="space-y-2">
                <div class="font-semibold">{{ (o.evidence_file ? 'ord.replace' : 'ord.upload') | t }}</div>
                <p class="text-xs opacity-70">{{ 'ord.uploadHint' | t }}</p>
                <input type="file" class="file-input file-input-bordered w-full" accept="image/jpeg,image/png,image/webp,application/pdf" (change)="pick($event)" />
                @if (preview()) { <img [src]="preview()" alt="" class="max-h-56 rounded-box border border-base-300" /> }
                @if (file()?.type === 'application/pdf') { <div class="text-sm">📄 {{ file()!.name }}</div> }
                <input class="input input-bordered w-full" maxlength="200" [placeholder]="'ord.reference' | t" [(ngModel)]="reference" />
                @if (fileErr()) { <div class="text-error text-sm">{{ fileErr() }}</div> }
                <button class="btn btn-primary w-full" [disabled]="!file() || busy()" (click)="send()">{{ busy() ? '…' : ('ord.send' | t) }}</button>
                @if (o.evidence_file) { <a class="link text-sm" [href]="'/api/portal/orders/' + o.id + '/proof'" target="_blank" rel="noopener">📎 {{ 'ord.view' | t }}</a> }
              </div>
            }
          }
        }
      </div></div>
      <a routerLink="/pagos" class="btn btn-ghost btn-sm mt-3">← {{ 'pay.title' | t }}</a>
    } @else if (missing()) { <div class="alert alert-warning">{{ 'common.error' | t }}</div> }
    @else { <div class="skeleton h-80 w-full"></div> }`,
})
export class Order implements OnInit, OnDestroy {
  private api = inject(Api); private route = inject(ActivatedRoute); private rt = inject(Rt); i18n = inject(I18n);
  shop = shopUrl();
  o = signal<any>(null); missing = signal(false); busy = signal(false);
  file = signal<File | null>(null); preview = signal(''); fileErr = signal(''); reference = '';
  private id = ''; private sub: Subscription | null = null; private timer: ReturnType<typeof setInterval> | null = null;
  cls = (st: string) => ({ paid: 'badge-success', verifying: 'badge-warning', pending: 'badge-ghost', rejected: 'badge-error', expired: 'badge-neutral' } as Record<string, string>)[st] || 'badge-ghost';
  money = (n: number, c: string) => { try { return new Intl.NumberFormat(this.i18n.lang(), { style: 'currency', currency: c }).format(n); } catch { return `${n} ${c}`; } };
  details = (o: any) => Object.entries(o.method?.details || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => ({ k, v: String(v) }));
  label = (k: string) => { const t = this.i18n.t('det.' + k); return t === 'det.' + k ? k : t; };

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get('id') || '';
    this.load();
    // Cuando el admin confirma o rechaza, se actualiza solo (y un repaso cada 30 s por si se cortó el tiempo real).
    this.sub = this.rt.events.subscribe((e: any) => { if (e.type === 'payment' && e.payment_id === this.id) this.load(); });
    this.timer = setInterval(() => { const st = this.o()?.state_effective; if (!document.hidden && (st === 'verifying' || st === 'pending' || (st === 'paid' && this.o()?.fulfillment !== 'done'))) this.load(); }, 30000);
  }
  ngOnDestroy() { this.sub?.unsubscribe(); if (this.timer) clearInterval(this.timer); if (this.preview()) URL.revokeObjectURL(this.preview()); }
  async load() { try { this.o.set((await this.api.get(`/api/portal/orders/${this.id}`)).order); } catch { this.missing.set(true); } }
  pick(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0] || null;
    this.fileErr.set(''); if (this.preview()) URL.revokeObjectURL(this.preview()); this.preview.set('');
    if (f && f.size > MAX) { this.file.set(null); this.fileErr.set(this.i18n.t('ord.tooLarge')); return; }
    if (f && !TYPES.includes(f.type)) { this.file.set(null); this.fileErr.set(this.i18n.t('ord.badType')); return; }
    this.file.set(f);
    if (f && f.type.startsWith('image/')) this.preview.set(URL.createObjectURL(f));
  }
  async send() {
    const f = this.file(); if (!f) return;
    this.busy.set(true); this.fileErr.set('');
    try {
      const r = await this.api.upload(`/api/portal/orders/${this.id}/proof`, f, { reference: this.reference.trim() || undefined });
      this.o.set(r.order); this.file.set(null); if (this.preview()) URL.revokeObjectURL(this.preview()); this.preview.set('');
    } catch (e) {
      const c = (e as ApiError).code;
      this.fileErr.set(this.i18n.t(c === 'too_large' ? 'ord.tooLarge' : c === 'bad_type' ? 'ord.badType' : c === 'rate_limited' ? 'common.rateLimited' : 'common.error'));
    } finally { this.busy.set(false); }
  }
  async copy(v: string) { try { await navigator.clipboard.writeText(v); } catch { /* sin portapapeles */ } }
}
