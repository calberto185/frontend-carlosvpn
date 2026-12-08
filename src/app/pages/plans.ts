import { ActivatedRoute } from '@angular/router';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

const FALLBACK_CURRENCIES = ['USD', 'EUR', 'RUB', 'PEN', 'USDT'];
const blank = () => ({
  id: '', names: {} as Record<string, string>, descriptions: {} as Record<string, string>, features: {} as Record<string, string>,
  amount: 0, currency: 'USD', duration_days: 30, trafficMode: 'unlimited', gb: 100, monthlyReset: false, hwid_limit: 3, panel_ids: [] as string[],
  active: false, visible: false, main: false, sort: 0, country_prices: [] as { country: string; amount: number; currency: string }[],
});

@Component({
  selector: 'app-plans',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex items-center gap-2 mb-4"><h1 class="text-2xl grow">{{ 'plans.title' | t }}</h1>
      @if (auth.can('settings/plans', 'create')) { <button class="btn btn-primary btn-sm" (click)="open()">+ {{ 'plans.new' | t }}</button> }</div>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr><th>{{ 'common.name' | t }}</th><th>{{ 'plans.price' | t }}</th><th>{{ 'plans.duration' | t }}</th><th>{{ 'plans.traffic' | t }}</th><th>{{ 'plans.hwid' | t }}</th><th>{{ 'common.status' | t }}</th></tr></thead>
        <tbody>
          @for (p of list(); track p.id) {
            <tr class="hover cursor-pointer" (click)="open(p)">
              <td><div class="font-medium">{{ name(p) }}</div><div class="text-xs opacity-60 mono">{{ p.id }}</div></td>
              <td>{{ p.price.amount }} {{ p.price.currency }}@if (p.country_prices?.length) { <span class="badge badge-ghost badge-sm ms-1">+{{ p.country_prices.length }}</span> }</td>
              <td>{{ p.duration_days }} {{ 'common.days' | t }}</td>
              <td>{{ p.traffic.mode === 'quota' ? p.traffic.gb + ' GB' + (p.traffic.monthly_reset ? (' / ' + ('plans.perMonth' | t)) : '') : ('plans.unlimited' | t) }}</td><td>{{ p.hwid_limit }}</td>
              <td><span class="badge" [class]="p.active ? 'badge-success' : 'badge-ghost'">{{ p.active ? ('plans.active' | t) : '—' }}</span>
                @if (p.visible) { <span class="badge badge-info ms-1">👁</span> } @if (p.main) { <span class="badge badge-warning ms-1">★</span> }</td>
            </tr>
          } @empty { <tr><td colspan="6" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (trial(); as tr) {
      <div class="card bg-base-100 shadow mt-6"><div class="card-body p-4 gap-3">
        <div class="flex flex-wrap items-center gap-2"><h2 class="font-semibold grow">🎁 {{ 'trial.title' | t }}</h2>
          <span class="badge badge-ghost">{{ 'trial.total' | t }}: {{ tr.stats.total }}</span><span class="badge badge-ghost">24 h: {{ tr.stats.last_24h }}</span>
          <span class="badge badge-success badge-outline">{{ 'trial.converted' | t }}: {{ tr.stats.converted }}@if (tr.stats.total) { ({{ pct(tr.stats) }}%) }</span></div>
        <p class="text-sm opacity-70">{{ 'trial.help' | t }}</p>
        <fieldset [disabled]="!auth.can('settings/plans', 'update')" class="grid gap-3 sm:grid-cols-4">
          <label class="label cursor-pointer justify-start gap-2 sm:col-span-4"><input type="checkbox" class="toggle toggle-success" [(ngModel)]="tf.enabled" /><span class="label-text font-medium">{{ 'trial.enabled' | t }}</span></label>
          <label class="form-control"><span class="label-text">{{ 'trial.plan' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="tf.plan_id">@for (p of list(); track p.id) { <option [value]="p.id">{{ name(p) }} ({{ p.id }})</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'trial.days' | t }}</span><input class="input input-bordered input-sm" type="number" min="1" max="14" [(ngModel)]="tf.days" /></label>
          <label class="form-control"><span class="label-text">{{ 'trial.cap' | t }}</span><input class="input input-bordered input-sm" type="number" min="1" max="1000" [(ngModel)]="tf.daily_cap" /></label>
          <label class="label cursor-pointer justify-start gap-2 self-end"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="tf.notify_admin" /><span class="label-text">{{ 'trial.notify' | t }}</span></label>
          <div class="sm:col-span-4 flex flex-wrap gap-4"><span class="label-text opacity-70">{{ 'trial.channels' | t }}:</span>
            <label class="label cursor-pointer gap-2 p-0"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="tf.web" /><span class="label-text">mivpn</span></label>
            <label class="label cursor-pointer gap-2 p-0"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="tf.telegram" /><span class="label-text">Telegram</span></label>
            <label class="label cursor-pointer gap-2 p-0"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="tf.whatsapp" /><span class="label-text">WhatsApp</span></label></div>
        </fieldset>
        @if (auth.can('settings/plans', 'update')) { <div class="flex justify-end"><button class="btn btn-primary btn-sm" (click)="saveTrial()">{{ 'common.save' | t }}</button></div> }
      </div></div>
    }

    @if (modal()) {
      <div class="modal modal-open" (click)="modal.set(false)"><div class="modal-box max-w-4xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ editing() ? name(f) : ('plans.new' | t) }}</h3>
        <fieldset [disabled]="!canSave()" class="grid gap-3 sm:grid-cols-3">
          <label class="form-control"><span class="label-text">{{ 'plans.id' | t }}</span><input class="input input-bordered" [(ngModel)]="f.id" [disabled]="editing()" /></label>
          <label class="form-control"><span class="label-text">{{ 'plans.price' | t }}</span><input class="input input-bordered" type="number" min="0" step="0.01" [(ngModel)]="f.amount" /></label>
          <label class="form-control"><span class="label-text">{{ 'plans.currency' | t }}</span><select class="select select-bordered" [(ngModel)]="f.currency">@for (c of currencies(); track c) { <option>{{ c }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'plans.duration' | t }} ({{ 'common.days' | t }})</span><input class="input input-bordered" type="number" min="1" max="3650" [(ngModel)]="f.duration_days" /></label>
          <label class="form-control"><span class="label-text">{{ 'plans.traffic' | t }}</span><select class="select select-bordered" [(ngModel)]="f.trafficMode"><option value="unlimited">{{ 'plans.unlimited' | t }}</option><option value="quota">{{ 'plans.quota' | t }}</option></select></label>
          @if (f.trafficMode === 'quota') { <label class="form-control"><span class="label-text">{{ 'plans.gb' | t }}</span><input class="input input-bordered" type="number" min="1" [(ngModel)]="f.gb" /></label> } @else { <div></div> }
          @if (f.trafficMode === 'quota') { <label class="label cursor-pointer justify-start gap-2 sm:col-span-3"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="f.monthlyReset" /><span class="label-text">{{ 'plans.monthlyReset' | t }}</span></label> }
          <label class="form-control"><span class="label-text">{{ 'plans.hwid' | t }}</span><input class="input input-bordered" type="number" min="1" max="50" [(ngModel)]="f.hwid_limit" /></label>
          <div class="sm:col-span-2 flex flex-wrap gap-4 items-end pb-1">
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-success toggle-sm" [(ngModel)]="f.active" /><span class="label-text">{{ 'plans.active' | t }}</span></label>
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="f.visible" /><span class="label-text">{{ 'plans.visible' | t }}</span></label>
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-warning toggle-sm" [(ngModel)]="f.main" /><span class="label-text">{{ 'plans.main' | t }}</span></label>
          </div>
          <div class="sm:col-span-3"><span class="label-text">{{ 'plans.panelIds' | t }}</span>
            <div class="flex flex-wrap gap-3 mt-1">@for (p of panels(); track p.id) { <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [checked]="f.panel_ids.includes(p.id)" (change)="togglePanel(p.id)" /><span class="label-text">{{ p.name || p.id }}</span></label> }</div></div>

          <div class="sm:col-span-3 border-t border-base-300 pt-3">
            <div class="tabs tabs-boxed w-fit mb-2">@for (l of langs; track l.code) { <a class="tab" [class.tab-active]="el() === l.code" (click)="el.set(l.code)">{{ l.code }}</a> }</div>
            <div class="grid gap-3 sm:grid-cols-3">
              <label class="form-control"><span class="label-text">{{ 'plans.names' | t }} ({{ el() }})</span><input class="input input-bordered" [(ngModel)]="f.names[el()]" maxlength="60" /></label>
              <label class="form-control"><span class="label-text">{{ 'plans.descriptions' | t }} ({{ el() }})</span><textarea class="textarea textarea-bordered" [(ngModel)]="f.descriptions[el()]" maxlength="300"></textarea></label>
              <label class="form-control"><span class="label-text">{{ 'plans.features' | t }} ({{ el() }})</span><textarea class="textarea textarea-bordered" [(ngModel)]="f.features[el()]"></textarea></label>
            </div>
          </div>

          <div class="sm:col-span-3 border-t border-base-300 pt-3">
            <div class="flex items-center gap-2 mb-2"><span class="font-semibold grow">{{ 'plans.countryPrices' | t }}</span><button type="button" class="btn btn-xs" (click)="addCountry()">+ {{ 'plans.addCountry' | t }}</button></div>
            @for (c of f.country_prices; track $index) {
              <div class="flex gap-2 mb-1"><input class="input input-bordered input-sm w-20 uppercase" maxlength="2" placeholder="PE" list="plan-countries" [(ngModel)]="c.country" />
                <input class="input input-bordered input-sm w-28" type="number" min="0" step="0.01" [(ngModel)]="c.amount" />
                <select class="select select-bordered select-sm" [(ngModel)]="c.currency">@for (x of currencies(); track x) { <option>{{ x }}</option> }</select>
                <button type="button" class="btn btn-ghost btn-sm text-error" (click)="f.country_prices.splice($index, 1)">✕</button></div>
            }
            <datalist id="plan-countries">@for (x of countryOpts(); track x.code) { <option [value]="x.code">{{ x.name }}</option> }</datalist>
          </div>
        </fieldset>
        <div class="modal-action">
          @if (editing() && auth.can('settings/plans', 'delete')) { <button class="btn btn-ghost text-error me-auto" (click)="remove()">🗑 {{ 'common.delete' | t }}</button> }
          <button class="btn" (click)="modal.set(false)">{{ 'common.close' | t }}</button>
          @if (canSave()) { <button class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button> }</div>
      </div></div>
    }`,
})
export class Plans implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS; currencies = signal<string[]>(FALLBACK_CURRENCIES); countryOpts = signal<{ code: string; name: string }[]>([]);
  list = signal<any[]>([]); panels = signal<any[]>([]); modal = signal(false); editing = signal(false); el = signal('es');
  f: any = blank();
  trial = signal<any>(null); tf: any = {};
  pct = (st: any) => Math.round((st.converted / st.total) * 100);
  canSave = () => this.auth.can('settings/plans', this.editing() ? 'update' : 'create');
  name = (p: any) => p.names?.[this.i18n.lang()] || p.names?.es || p.names?.en || p.id;

  private route = inject(ActivatedRoute);
  async ngOnInit() {
    await this.load();
    this.loadTrial();
    const edit = this.route.snapshot.queryParamMap.get('edit'); // desde Tienda → «Textos y precios»
    if (edit) { const p = this.list().find((x) => x.id === edit); if (p) this.open(p); }
    // Monedas y países reales del catálogo mundial (si el rol puede verlos).
    if (this.auth.can('settings/countries')) {
      const c = await this.api.get('/api/countries').catch(() => null);
      if (c) { this.currencies.set(c.currencies); this.countryOpts.set(c.countries.map((x: any) => ({ code: x.code, name: x.name }))); }
    }
    if (this.auth.can('settings/servers')) { const r = await this.act.run(() => this.api.get('/api/panels')); if (r) this.panels.set(r.panels); }
  }
  async loadTrial() { const r = await this.api.get('/api/trial-settings').catch(() => null); if (r) { this.trial.set(r); this.tf = { ...r.settings }; } }
  async saveTrial() {
    const t = this.tf; const r = await this.act.run(() => this.api.put('/api/trial-settings', { ...t, days: Number(t.days), daily_cap: Number(t.daily_cap) }), 'common.saved');
    if (r) this.loadTrial();
  }
  async load() { const r = await this.act.run(() => this.api.get('/api/plans')); if (r) this.list.set(r.plans); }

  open(p?: any) {
    this.el.set(this.i18n.lang()); this.editing.set(!!p);
    if (!p) { this.f = blank(); }
    else {
      this.f = { ...blank(), id: p.id, names: { ...p.names }, descriptions: { ...p.descriptions }, amount: p.price.amount, currency: p.price.currency, duration_days: p.duration_days,
        trafficMode: p.traffic.mode, gb: p.traffic.gb || 100, monthlyReset: !!p.traffic.monthly_reset, hwid_limit: p.hwid_limit, panel_ids: [...p.panel_ids], active: !!p.active, visible: !!p.visible, main: !!p.main, sort: p.sort || 0,
        features: Object.fromEntries(Object.entries(p.features || {}).map(([k, v]) => [k, (v as string[]).join('\n')])),
        country_prices: (p.country_prices || []).map((c: any) => ({ ...c })) };
    }
    this.modal.set(true);
  }
  togglePanel(id: string) { const a = this.f.panel_ids; const i = a.indexOf(id); i >= 0 ? a.splice(i, 1) : a.push(id); }
  addCountry() { this.f.country_prices.push({ country: '', amount: this.f.amount, currency: this.f.currency }); }

  private body() {
    const f = this.f;
    const body: any = {
      names: f.names, descriptions: f.descriptions, price: { amount: Number(f.amount), currency: f.currency }, duration_days: Number(f.duration_days),
      traffic: f.trafficMode === 'quota' ? { mode: 'quota', gb: Number(f.gb), ...(f.monthlyReset ? { monthly_reset: true } : {}) } : { mode: 'unlimited' }, hwid_limit: Number(f.hwid_limit), panel_ids: f.panel_ids,
      active: f.active, visible: f.visible, main: f.main, sort: Number(f.sort) || 0,
      features: Object.fromEntries(Object.entries(f.features as Record<string, string>).map(([k, v]) => [k, v.split('\n').map((x) => x.trim()).filter(Boolean)])),
      country_prices: f.country_prices.map((c: any) => ({ country: String(c.country).trim(), amount: Number(c.amount), currency: c.currency })),
    };
    if (!this.editing()) body.id = f.id.trim();
    return body;
  }
  // Borrar: el backend solo lo permite si ninguna suscripción vigente ni orden abierta usa el plan.
  async remove() {
    const u = await this.act.run(() => this.api.get(`/api/plans/${this.f.id}/usage`));
    if (!u) return;
    if (u.subscriptions || u.open_orders) { alert(this.i18n.t('plans.inUse').replace('{s}', String(u.subscriptions)).replace('{o}', String(u.open_orders))); return; }
    if (!confirm(this.i18n.t('plans.deleteAsk').replace('{id}', this.f.id).replace('{p}', String(u.paid_payments)))) return;
    const r = await this.act.run(() => this.api.delete(`/api/plans/${this.f.id}`), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
  async save() {
    const r = await this.act.run(() => (this.editing() ? this.api.patch(`/api/plans/${this.f.id}`, this.body()) : this.api.post('/api/plans', this.body())), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
}
