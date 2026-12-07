import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

type Field = { k: string; secret?: boolean; ph?: string; upper?: boolean; opts?: string[] };
const GW: { id: string; icon: string; fields: Field[]; url: string }[] = [
  { id: 'cryptomus', icon: '🪙', url: 'https://app.cryptomus.com', fields: [{ k: 'merchant', ph: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx' }, { k: 'api_key', secret: true }] },
  { id: 'binancepay', icon: '🟡', url: 'https://merchant.binance.com', fields: [{ k: 'api_key' }, { k: 'secret', secret: true }, { k: 'currency', ph: 'USDT', upper: true }] },
  { id: 'bybitpay', icon: '🟠', url: 'https://www.bybit.com/en/bybitpay/', fields: [{ k: 'merchant_id', ph: '305142568' }, { k: 'api_key' }, { k: 'secret', secret: true }, { k: 'currency', ph: 'USDT', upper: true }, { k: 'mode', opts: ['live', 'test'] }] },
  { id: 'mercadopago', icon: '💙', url: 'https://www.mercadopago.com.pe/developers/panel/app', fields: [{ k: 'access_token', secret: true, ph: 'APP_USR-…' }, { k: 'currency', ph: 'PEN', upper: true }] },
  { id: 'nowpayments', icon: '🔷', url: 'https://account.nowpayments.io', fields: [{ k: 'api_key', secret: true }, { k: 'ipn_secret', secret: true }] },
  { id: 'cryptobot', icon: '🤖', url: 'https://t.me/CryptoBot', fields: [{ k: 'token', secret: true }] },
];

// Panel → Pasarelas de pago: claves (cifradas), URL del webhook, prueba y pasos para cada pasarela automática.
@Component({
  selector: 'app-gateways',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <h1 class="text-2xl grow">⚡ {{ 'gw.title' | t }}</h1>
      <a class="btn btn-sm" routerLink="/payment-methods">🏦 {{ 'nav.methods' | t }} →</a>
    </div>
    <p class="text-sm opacity-70 mb-4">{{ 'gw.intro' | t }}</p>
    @if (v(); as x) {
      <div class="grid gap-4 xl:grid-cols-2">
        @for (g of gws; track g.id) {
          <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
            <div class="flex items-center gap-2">
              <span class="text-2xl">{{ g.icon }}</span><h2 class="font-semibold text-lg grow">{{ 'gw.' + g.id + '.name' | t }}</h2>
              <span class="badge" [class]="x.ready[g.id] ? 'badge-success' : 'badge-ghost'">{{ (x.ready[g.id] ? 'gw.ready' : 'gw.notReady') | t }}</span>
            </div>
            <p class="text-xs opacity-70">{{ 'gw.' + g.id + '.what' | t }}</p>
            @if (x[g.id].from_env) { <div class="text-xs badge badge-outline">{{ 'gw.fromEnv' | t }}</div> }
            @for (f of g.fields; track f.k) {
              <label class="form-control"><span class="label-text text-xs">{{ 'gw.f.' + f.k | t }}@if (f.secret && x[g.id]['has_' + f.k]) { <span class="text-success"> · {{ 'gw.saved' | t }}</span> }</span>
                @if (f.opts) {
                  <select class="select select-bordered select-sm" [(ngModel)]="form[g.id][f.k]" [disabled]="!canEdit">
                    @for (o of f.opts; track o) { <option [value]="o">{{ 'gw.' + f.k + '.' + o | t }}</option> }
                  </select>
                } @else {
                <input class="input input-bordered input-sm font-mono" [class.uppercase]="f.upper" [type]="f.secret ? 'password' : 'text'" autocomplete="off"
                  [placeholder]="f.secret && x[g.id]['has_' + f.k] ? ('gw.keep' | t) : (f.ph || '')" [(ngModel)]="form[g.id][f.k]" [disabled]="!canEdit" />
                }</label>
            }
            <label class="form-control"><span class="label-text text-xs">{{ 'gw.webhook' | t }}</span>
              <div class="join"><input class="input input-bordered input-sm join-item grow font-mono text-xs" [value]="x[g.id].webhook_url" readonly /><button class="btn btn-sm join-item" (click)="act.copy(x[g.id].webhook_url)">{{ 'common.copy' | t }}</button></div></label>
            <details class="text-xs"><summary class="cursor-pointer opacity-80">{{ 'gw.how' | t }}</summary>
              <p class="whitespace-pre-line mt-2 opacity-80">{{ 'gw.' + g.id + '.steps' | t }}</p>
              <a class="link" [href]="g.url" target="_blank" rel="noopener">{{ g.url }}</a></details>
            @if (canEdit) {
              <div class="flex flex-wrap gap-2 justify-end">
                @if (x.ready[g.id]) { <button class="btn btn-ghost btn-sm text-error me-auto" (click)="clear(g.id)">{{ 'gw.clear' | t }}</button> }
                @if (g.id === 'mercadopago' && x.ready[g.id]) { <button class="btn btn-sm" (click)="test(g.id)">{{ 'gw.test' | t }}</button> }
                <button class="btn btn-primary btn-sm" (click)="save(g)">{{ 'common.save' | t }}</button>
              </div>
            }
          </div></div>
        }
      </div>
      <div class="alert mt-4 text-sm"><span>💡 {{ 'gw.after' | t }}</span></div>
    }`,
})
export class Gateways implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canEdit = this.auth.can('settings/payment-methods', 'update');
  gws = GW;
  v = signal<any>(null);
  form: Record<string, Record<string, string>> = Object.fromEntries(GW.map((g) => [g.id, {}]));
  async ngOnInit() { await this.load(); }
  async load() {
    const r: any = await this.act.run(() => this.api.get('/api/gateways'));
    if (r) { this.v.set(r); for (const g of GW) { this.form[g.id] = {}; for (const f of g.fields) if (!f.secret) this.form[g.id][f.k] = r[g.id][f.k] || (f.opts ? f.opts[0] : ''); } }
  }
  async save(g: { id: string; fields: Field[] }) {
    const b: any = {}; for (const f of g.fields) { const v = (this.form[g.id][f.k] || '').trim(); if (!f.secret || v) b[f.k] = f.upper ? v.toUpperCase() : v; }
    const r = await this.act.run(() => this.api.put(`/api/gateways/${g.id}`, b), 'common.saved');
    if (r) await this.load();
  }
  async clear(id: string) { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.put(`/api/gateways/${id}`, { clear: true }), 'common.saved')) await this.load(); }
  async test(id: string) { const r: any = await this.act.run(() => this.api.post(`/api/gateways/${id}/test`, {})); if (r) alert(`✅ ${r.account} ${r.site || ''}`); }
}
