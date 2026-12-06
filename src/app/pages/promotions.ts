import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { SlicePipe } from '@angular/common';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

type Tab = 'coupons' | 'renewal' | 'referral';

// Panel → Promociones: cupones, oferta de renovación con cupón personal y programa de referidos.
@Component({
  selector: 'app-promotions',
  imports: [FormsModule, TPipe, RouterLink, SlicePipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <h1 class="text-2xl grow">🎟️ {{ 'promo.title' | t }}</h1>
      @if (tab() === 'coupons' && canCreate) { <button class="btn btn-primary btn-sm" (click)="open(null)">+ {{ 'promo.newCoupon' | t }}</button> }
    </div>
    <div role="tablist" class="tabs tabs-bordered mb-4">
      @for (x of tabs; track x) { <a role="tab" class="tab" [class.tab-active]="tab() === x" (click)="tab.set(x)">{{ 'promo.tab.' + x | t }}</a> }
    </div>

    @if (stats(); as st) {
      <div class="grid gap-3 grid-cols-2 lg:grid-cols-4 mb-4">
        <div class="stat bg-base-100 rounded-box shadow py-3"><div class="stat-title text-xs">{{ 'promo.k.redeemed' | t }}</div><div class="stat-value text-2xl">{{ st.coupons.redeemed }}</div>
          <div class="stat-desc">@for (c of curList(st.coupons.discount_by_currency); track c.k) { −{{ c.v }} {{ c.k }} } </div></div>
        <div class="stat bg-base-100 rounded-box shadow py-3"><div class="stat-title text-xs">{{ 'promo.k.renewal' | t }}</div><div class="stat-value text-2xl">{{ pct(st.renewal.used, st.renewal.sent) }}</div>
          <div class="stat-desc">{{ st.renewal.used }} / {{ st.renewal.sent }} {{ 'promo.k.offers' | t }}</div></div>
        <div class="stat bg-base-100 rounded-box shadow py-3"><div class="stat-title text-xs">{{ 'promo.k.referred' | t }}</div><div class="stat-value text-2xl">{{ st.referral.converted }}</div>
          <div class="stat-desc">{{ st.referral.invited }} {{ 'promo.k.invited' | t }}</div></div>
        <div class="stat bg-base-100 rounded-box shadow py-3"><div class="stat-title text-xs">{{ 'promo.k.days' | t }}</div><div class="stat-value text-2xl">{{ st.referral.days_given }}</div></div>
      </div>
    }

    @if (tab() === 'coupons') {
      <div class="flex gap-2 mb-2"><select class="select select-bordered select-sm" [(ngModel)]="origin" (change)="loadCoupons()">
        <option value="">{{ 'promo.allOrigins' | t }}</option>@for (o of origins; track o) { <option [value]="o">{{ 'promo.origin.' + o | t }}</option> }</select></div>
      <div class="card bg-base-100 shadow"><div class="overflow-x-auto"><table class="table table-sm">
        <thead><tr><th>{{ 'promo.f.code' | t }}</th><th>{{ 'promo.f.discount' | t }}</th><th>{{ 'promo.f.applies' | t }}</th><th>{{ 'promo.f.validUntil' | t }}</th><th>{{ 'promo.f.uses' | t }}</th><th></th></tr></thead>
        <tbody>@for (c of coupons(); track c.id) {
          <tr class="hover cursor-pointer" [class.opacity-50]="!c.active || expired(c)" (click)="open(c)">
            <td class="font-mono font-semibold">{{ c.code }} @if (c.client_id) { <span class="badge badge-ghost badge-xs">{{ 'promo.personal' | t }}</span> }</td>
            <td>{{ c.kind === 'percent' ? c.value + '%' : c.value + ' ' + c.currency }}</td>
            <td>{{ 'promo.ap.' + (c.applies || 'any') | t }}@if (c.first_only) { · {{ 'promo.firstOnly' | t }} }</td>
            <td class="font-mono text-xs">{{ c.valid_until ? (c.valid_until | slice: 0 : 10) : '—' }}</td>
            <td>{{ c.uses || 0 }}@if (c.max_uses) { / {{ c.max_uses }} }</td>
            <td><span class="badge badge-sm badge-ghost">{{ 'promo.origin.' + (c.origin || 'manual') | t }}</span></td>
          </tr>
        } @empty { <tr><td colspan="6" class="text-center opacity-60 py-6">{{ 'promo.none' | t }}</td></tr> }</tbody>
      </table></div></div>
      <p class="text-xs opacity-60 mt-2">{{ 'promo.couponHelp' | t }}</p>
    }

    @if (tab() === 'renewal') { @if (cfg(); as c) {
      <div class="card bg-base-100 shadow max-w-2xl"><div class="card-body gap-3">
        <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-primary" [(ngModel)]="c.renewal.enabled" [disabled]="!canEdit" /><span class="label-text font-semibold">{{ 'promo.ren.enabled' | t }}</span></label>
        <p class="text-sm opacity-70">{{ 'promo.ren.help' | t }}</p>
        <div class="grid grid-cols-3 gap-3">
          <label class="form-control"><span class="label-text">{{ 'promo.ren.days' | t }}</span><input type="number" min="1" max="30" class="input input-bordered input-sm" [(ngModel)]="c.renewal.days_before" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'promo.ren.value' | t }}</span><input type="number" min="1" max="90" class="input input-bordered input-sm" [(ngModel)]="c.renewal.value" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'promo.ren.hours' | t }}</span><input type="number" min="1" max="720" class="input input-bordered input-sm" [(ngModel)]="c.renewal.valid_hours" [disabled]="!canEdit" /></label>
        </div>
        <div class="font-semibold text-sm mt-2">{{ 'promo.ren.texts' | t }}</div>
        <p class="text-xs opacity-60">{{ 'promo.ren.textsHelp' | t }}</p>
        @for (l of ['es', 'en', 'ru']; track l) {
          <label class="form-control"><span class="label-text uppercase text-xs">{{ l }}</span><textarea class="textarea textarea-bordered textarea-sm h-20" maxlength="1000" [placeholder]="'promo.ren.default' | t" [ngModel]="c.renewal.texts?.[l] || ''" (ngModelChange)="setText(l, $event)" [disabled]="!canEdit"></textarea></label>
        }
        @if (canEdit) { <button class="btn btn-primary btn-sm self-end" (click)="saveCfg()">{{ 'common.save' | t }}</button> }
      </div></div>
    } }

    @if (tab() === 'referral') { @if (cfg(); as c) {
      <div class="grid gap-4 xl:grid-cols-2">
        <div class="card bg-base-100 shadow"><div class="card-body gap-3">
          <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-primary" [(ngModel)]="c.referral.enabled" [disabled]="!canEdit" /><span class="label-text font-semibold">{{ 'promo.ref.enabled' | t }}</span></label>
          <p class="text-sm opacity-70">{{ 'promo.ref.help' | t }}</p>
          <div class="grid grid-cols-3 gap-3">
            <label class="form-control"><span class="label-text">{{ 'promo.ref.invitee' | t }}</span><input type="number" min="0" max="90" class="input input-bordered input-sm" [(ngModel)]="c.referral.invitee_value" [disabled]="!canEdit" /></label>
            <label class="form-control"><span class="label-text">{{ 'promo.ref.days' | t }}</span><input type="number" min="0" max="365" class="input input-bordered input-sm" [(ngModel)]="c.referral.referrer_days" [disabled]="!canEdit" /></label>
            <label class="form-control"><span class="label-text">{{ 'promo.ref.max' | t }}</span><input type="number" min="0" class="input input-bordered input-sm" [(ngModel)]="c.referral.max_rewards" [disabled]="!canEdit" /></label>
          </div>
          <p class="text-xs opacity-60">{{ 'promo.ref.where' | t }}</p>
          @if (canEdit) { <button class="btn btn-primary btn-sm self-end" (click)="saveCfg()">{{ 'common.save' | t }}</button> }
          @if (stats()?.referral?.top?.length) {
            <div class="divider my-1"></div><div class="font-semibold text-sm">{{ 'promo.ref.top' | t }}</div>
            @for (x of stats().referral.top; track x.client_id) { <a class="text-sm flex hover:underline" [routerLink]="['/clients', x.client_id]"><span class="grow">{{ x.name }}</span><b>{{ x.converted }}</b></a> }
          }
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body gap-2">
          <div class="font-semibold">{{ 'promo.ref.list' | t }}</div>
          <table class="table table-xs"><thead><tr><th>{{ 'promo.ref.who' | t }}</th><th>{{ 'promo.ref.friend' | t }}</th><th>{{ 'promo.ref.state' | t }}</th></tr></thead><tbody>
            @for (r of refs().rewarded; track r.id) { <tr><td><a class="link" [routerLink]="['/clients', r.referrer_id]">{{ r.referrer }}</a></td><td><a class="link" [routerLink]="['/clients', r.referred_id]">{{ r.referred }}</a></td>
              <td><span class="badge badge-success badge-sm">+{{ r.days }} d · {{ 'promo.ref.w.' + (r.where || 'none') | t }}</span></td></tr> }
            @for (r of refs().pending; track r.referred_id) { <tr><td><a class="link" [routerLink]="['/clients', r.referrer_id]">{{ r.referrer }}</a></td><td><a class="link" [routerLink]="['/clients', r.referred_id]">{{ r.referred }}</a></td>
              <td><span class="badge badge-ghost badge-sm">{{ 'promo.ref.waiting' | t }}</span></td></tr> }
            @if (!refs().rewarded.length && !refs().pending.length) { <tr><td colspan="3" class="opacity-60">{{ 'promo.none' | t }}</td></tr> }
          </tbody></table>
        </div></div>
      </div>
    } }

    @if (f) {
      <dialog class="modal modal-open"><div class="modal-box max-w-lg">
        <h3 class="font-bold text-lg mb-3">{{ (f.id ? 'promo.coupon' : 'promo.newCoupon') | t }}</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control col-span-2"><span class="label-text">{{ 'promo.f.code' | t }}</span>
            <div class="join"><input class="input input-bordered input-sm join-item grow uppercase font-mono" maxlength="24" [(ngModel)]="f.code" [disabled]="!editable()" />
              @if (!f.id) { <button type="button" class="btn btn-sm join-item" (click)="f.code = randomCode()">🎲</button> }</div></label>
          <label class="form-control"><span class="label-text">{{ 'promo.f.kind' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="f.kind" [disabled]="!editable()"><option value="percent">%</option><option value="fixed">{{ 'promo.fixed' | t }}</option></select></label>
          <label class="form-control"><span class="label-text">{{ 'promo.f.value' | t }}</span><input type="number" min="1" class="input input-bordered input-sm" [(ngModel)]="f.value" [disabled]="!editable()" /></label>
          @if (f.kind === 'fixed') { <label class="form-control"><span class="label-text">{{ 'promo.f.currency' | t }}</span><input class="input input-bordered input-sm uppercase" maxlength="5" [(ngModel)]="f.currency" [disabled]="!editable()" /></label> }
          <label class="form-control"><span class="label-text">{{ 'promo.f.applies' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="f.applies" [disabled]="!editable()">@for (a of ['any', 'new', 'renew']; track a) { <option [value]="a">{{ 'promo.ap.' + a | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'promo.f.maxUses' | t }}</span><input type="number" min="0" class="input input-bordered input-sm" [(ngModel)]="f.max_uses" [disabled]="!editable()" /></label>
          <label class="form-control"><span class="label-text">{{ 'promo.f.perClient' | t }}</span><input type="number" min="0" class="input input-bordered input-sm" [(ngModel)]="f.per_client" [disabled]="!editable()" /></label>
          <label class="form-control"><span class="label-text">{{ 'promo.f.validFrom' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="f.valid_from" [disabled]="!editable()" /></label>
          <label class="form-control"><span class="label-text">{{ 'promo.f.validUntil' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="f.valid_until" [disabled]="!editable()" /></label>
          <div class="form-control col-span-2"><span class="label-text">{{ 'promo.f.plans' | t }}</span>
            <div class="flex flex-wrap gap-3 mt-1">@for (p of plans(); track p.id) { <label class="label cursor-pointer gap-1 p-0"><input type="checkbox" class="checkbox checkbox-xs" [checked]="f.plans.includes(p.id)" (change)="togglePlan(p.id)" [disabled]="!editable()" /><span class="label-text text-sm">{{ p.name }}</span></label> }</div>
            <span class="label-text-alt opacity-60">{{ 'promo.f.plansHelp' | t }}</span></div>
          <label class="label cursor-pointer justify-start gap-2 col-span-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="f.first_only" [disabled]="!editable()" /><span class="label-text">{{ 'promo.firstOnly' | t }}</span></label>
          <label class="label cursor-pointer justify-start gap-2 col-span-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="f.active" [disabled]="!editable()" /><span class="label-text">{{ 'promo.active' | t }}</span></label>
          <label class="form-control col-span-2"><span class="label-text">{{ 'promo.f.note' | t }}</span><input class="input input-bordered input-sm" maxlength="200" [(ngModel)]="f.note" [disabled]="!editable()" /></label>
        </div>
        @if (f.id) { <p class="text-xs opacity-60 mt-2">{{ 'promo.f.uses' | t }}: {{ f.uses || 0 }} · {{ 'promo.origin.' + (f.origin || 'manual') | t }}</p> }
        <div class="modal-action">
          @if (f.id && canDelete && !f.uses) { <button class="btn btn-error btn-outline btn-sm me-auto" (click)="remove()">{{ 'common.delete' | t }}</button> }
          <button class="btn btn-sm" (click)="f = null">{{ 'common.cancel' | t }}</button>
          @if (editable()) { <button class="btn btn-primary btn-sm" [disabled]="!f.code || !f.value" (click)="save()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="f = null"></div></dialog>
    }
  `,
})
export class Promotions implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('promotions', 'create'); canEdit = this.auth.can('promotions', 'update'); canDelete = this.auth.can('promotions', 'delete');
  tabs: Tab[] = ['coupons', 'renewal', 'referral'];
  origins = ['manual', 'renewal'];
  tab = signal<Tab>('coupons');
  coupons = signal<any[]>([]); stats = signal<any>(null); cfg = signal<any>(null); refs = signal<any>({ rewarded: [], pending: [] }); plans = signal<any[]>([]);
  origin = '';
  f: any = null;
  editable = () => (this.f?.id ? this.canEdit : this.canCreate);
  pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '—');
  curList = (m: any) => Object.entries(m || {}).map(([k, v]) => ({ k, v }));
  expired = (c: any) => c.valid_until && new Date(c.valid_until) < new Date();
  randomCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => A[b % A.length]).join(''); }

  async ngOnInit() { await Promise.all([this.loadCoupons(), this.load()]); }
  async load() {
    const [st, c, r, p]: any[] = await Promise.all([
      this.act.run(() => this.api.get('/api/promo/stats')), this.act.run(() => this.api.get('/api/promo/settings')),
      this.act.run(() => this.api.get('/api/promo/referrals')), this.api.get('/api/plans').catch(() => ({ plans: [] })),
    ]);
    if (st) this.stats.set(st); if (c) this.cfg.set(c); if (r) this.refs.set(r);
    this.plans.set((p?.plans || []).map((x: any) => ({ id: x.id, name: (x.names && (x.names[this.i18n.lang()] || x.names.es || Object.values(x.names)[0])) || x.id })));
  }
  async loadCoupons() { const r: any = await this.act.run(() => this.api.get('/api/promo/coupons', { origin: this.origin })); if (r) this.coupons.set(r.coupons); }
  open(c: any) {
    const d = (v: any) => (v ? String(v).slice(0, 10) : '');
    this.f = c ? { ...c, plans: [...(c.plans || [])], valid_from: d(c.valid_from), valid_until: d(c.valid_until) }
      : { id: null, code: this.randomCode(), kind: 'percent', value: 10, currency: 'USD', applies: 'any', max_uses: 0, per_client: 1, valid_from: '', valid_until: '', plans: [], first_only: false, active: true, note: '' };
  }
  togglePlan(id: string) { const l = this.f.plans as string[]; this.f.plans = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; }
  async save() {
    const f = this.f;
    const body = { code: f.code, kind: f.kind, value: Number(f.value), currency: f.kind === 'fixed' ? String(f.currency).toUpperCase() : undefined, applies: f.applies, max_uses: Number(f.max_uses) || 0,
      per_client: Number(f.per_client) || 0, valid_from: f.valid_from ? `${f.valid_from}T00:00:00-05:00` : null, valid_until: f.valid_until ? `${f.valid_until}T23:59:59-05:00` : null, plans: f.plans, first_only: !!f.first_only, active: !!f.active, note: f.note };
    const r = await this.act.run(() => (f.id ? this.api.put(`/api/promo/coupons/${f.id}`, body) : this.api.post('/api/promo/coupons', body)), 'common.saved');
    if (r) { this.f = null; await this.loadCoupons(); }
  }
  async remove() { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.delete(`/api/promo/coupons/${this.f.id}`), 'common.saved')) { this.f = null; await this.loadCoupons(); } }
  setText(l: string, v: string) { const c = this.cfg(); c.renewal.texts = { ...(c.renewal.texts || {}), [l]: v }; }
  async saveCfg() {
    const c = this.cfg();
    const r = await this.act.run(() => this.api.put('/api/promo/settings', { renewal: { ...c.renewal, days_before: Number(c.renewal.days_before), value: Number(c.renewal.value), valid_hours: Number(c.renewal.valid_hours) },
      referral: { ...c.referral, invitee_value: Number(c.referral.invitee_value), referrer_days: Number(c.referral.referrer_days), max_rewards: Number(c.referral.max_rewards) || 0 } }), 'common.saved');
    if (r) { this.cfg.set(r); await this.load(); }
  }
}
