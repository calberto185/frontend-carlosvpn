import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

const blank = () => ({
  id: '', type: 'mobile_wallet', names: {} as Record<string, string>, instructions: {} as Record<string, string>,
  account: '', holder: '', bank: '', network: '', currency: '', qr_url: '', countries: '', active: true, visible: true, sort: 0,
});

@Component({
  selector: 'app-methods',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex items-center gap-2 mb-4"><h1 class="text-2xl grow">{{ 'meth.title' | t }}</h1>
      @if (auth.can('settings/payment-methods', 'create')) { <button class="btn btn-primary btn-sm" (click)="open()">+ {{ 'meth.new' | t }}</button> }</div>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr><th>{{ 'common.name' | t }}</th><th>{{ 'meth.type' | t }}</th><th>{{ 'common.country' | t }}</th><th>{{ 'common.status' | t }}</th></tr></thead>
        <tbody>
          @for (m of list(); track m.id) {
            <tr class="hover cursor-pointer" (click)="open(m)">
              <td><div class="font-medium">{{ nm(m.names) || m.id }}</div><div class="text-xs opacity-60 mono">{{ m.id }}</div></td>
              <td>{{ ('mt.' + m.type) | t }}@if (m.automatic) { <span class="badge badge-outline badge-xs ms-1">{{ 'meth.automatic' | t }}</span> }</td>
              <td>@if (m.countries?.length) { @for (c of m.countries.slice(0, 6); track c) { <span class="badge badge-ghost badge-sm me-1">{{ c }}</span> } @if (m.countries.length > 6) { <span class="text-xs opacity-60">+{{ m.countries.length - 6 }}</span> } } @else { <span class="badge badge-info badge-sm">{{ 'meth.global' | t }}</span> }</td>
              <td><span class="badge" [class]="m.active ? 'badge-success' : 'badge-ghost'">{{ m.active ? ('plans.active' | t) : '—' }}</span>
                @if (m.visible === false) { <span class="badge badge-ghost ms-1">🚫👁</span> }
                @if (m.automatic && !m.ready) { <span class="badge badge-error badge-outline ms-1">{{ 'meth.notReady' | t }}</span> }</td>
            </tr>
          } @empty { <tr><td colspan="4" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (modal()) {
      <div class="modal modal-open" (click)="modal.set(false)"><div class="modal-box max-w-3xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ editing() ? (nm(f.names) || f.id) : ('meth.new' | t) }}</h3>
        <fieldset [disabled]="!canSave()" class="grid gap-3 sm:grid-cols-2">
          <label class="form-control"><span class="label-text">{{ 'plans.id' | t }}</span><input class="input input-bordered" maxlength="32" placeholder="yape" [(ngModel)]="f.id" [disabled]="editing()" /></label>
          <label class="form-control"><span class="label-text">{{ 'meth.type' | t }}</span>
            <select class="select select-bordered" [(ngModel)]="f.type" [disabled]="editing()">
              <optgroup [label]="'meth.manual' | t">@for (x of types().manual; track x) { <option [value]="x">{{ 'mt.' + x | t }}</option> }</optgroup>
              <optgroup [label]="'meth.gateway' | t">@for (x of types().gateway; track x) { <option [value]="x">{{ 'mt.' + x | t }}</option> }</optgroup>
            </select></label>

          @if (isGateway()) {
            <div class="sm:col-span-2 alert alert-info text-sm"><span>{{ 'meth.gatewayHint' | t }}</span></div>
          } @else {
            <label class="form-control sm:col-span-2"><span class="label-text">{{ 'meth.account' | t }}</span><input class="input input-bordered mono" maxlength="200" [(ngModel)]="f.account" /></label>
            <label class="form-control"><span class="label-text">{{ 'meth.holder' | t }}</span><input class="input input-bordered" maxlength="120" [(ngModel)]="f.holder" /></label>
            <label class="form-control"><span class="label-text">{{ 'meth.bank' | t }}</span><input class="input input-bordered" maxlength="120" [(ngModel)]="f.bank" /></label>
            <label class="form-control"><span class="label-text">{{ 'meth.network' | t }}</span><input class="input input-bordered" maxlength="40" [(ngModel)]="f.network" /></label>
            <label class="form-control"><span class="label-text">{{ 'meth.currency' | t }}</span><input class="input input-bordered uppercase" maxlength="10" placeholder="PEN, USDT…" [(ngModel)]="f.currency" /></label>
            <label class="form-control sm:col-span-2"><span class="label-text">{{ 'meth.qr' | t }}</span><input class="input input-bordered" maxlength="500" placeholder="https://" [(ngModel)]="f.qr_url" /></label>
          }

          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'meth.countries' | t }}</span><input class="input input-bordered uppercase" placeholder="PE, CO" [(ngModel)]="f.countries" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'meth.countriesHint' | t }}</span></label>

          <div class="sm:col-span-2 flex flex-wrap gap-4 items-end">
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-success toggle-sm" [(ngModel)]="f.active" /><span class="label-text">{{ 'plans.active' | t }}</span></label>
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="f.visible" /><span class="label-text">{{ 'plans.visible' | t }}</span></label>
            <label class="form-control w-24"><span class="label-text">{{ 'meth.sort' | t }}</span><input class="input input-bordered input-sm" type="number" [(ngModel)]="f.sort" /></label>
          </div>

          <div class="sm:col-span-2 border-t border-base-300 pt-3">
            <div class="tabs tabs-boxed w-fit mb-2">@for (l of langs; track l.code) { <a class="tab" [class.tab-active]="el() === l.code" (click)="el.set(l.code)">{{ l.code }}</a> }</div>
            <div class="grid gap-3">
              <label class="form-control"><span class="label-text">{{ 'meth.names' | t }} ({{ el() }})</span><input class="input input-bordered" maxlength="60" [(ngModel)]="f.names[el()]" /></label>
              <label class="form-control"><span class="label-text">{{ 'meth.instructions' | t }} ({{ el() }})</span><textarea class="textarea textarea-bordered" rows="3" maxlength="600" [(ngModel)]="f.instructions[el()]"></textarea></label>
            </div>
          </div>
        </fieldset>
        <div class="modal-action">
          @if (editing() && auth.can('settings/payment-methods', 'delete')) { <button class="btn btn-ghost text-error me-auto" (click)="remove()">{{ 'common.delete' | t }}</button> }
          <button class="btn" (click)="modal.set(false)">{{ 'common.close' | t }}</button>
          @if (canSave()) { <button class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button> }
        </div>
      </div></div>
    }`,
})
export class Methods implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS;
  list = signal<any[]>([]); types = signal<{ manual: string[]; gateway: string[] }>({ manual: [], gateway: [] });
  modal = signal(false); editing = signal(false); el = signal('es');
  f: any = blank();
  canSave = () => this.auth.can('settings/payment-methods', this.editing() ? 'update' : 'create');
  isGateway = () => this.types().gateway.includes(this.f.type);
  nm = (o: any) => (o && (o[this.i18n.lang()] || o['en'] || o['es'] || o[Object.keys(o)[0]])) || '';

  ngOnInit() { this.load(); }
  async load() {
    const r = await this.act.run(() => this.api.get('/api/payment-methods'));
    if (r) { this.list.set(r.methods); this.types.set({ manual: r.types.manual, gateway: r.types.gateway }); }
  }

  open(m?: any) {
    this.el.set(this.i18n.lang()); this.editing.set(!!m);
    if (!m) this.f = blank();
    else {
      const d = m.details || {};
      this.f = { ...blank(), id: m.id, type: m.type, names: { ...m.names }, instructions: { ...(m.instructions || {}) }, account: d.account || '', holder: d.holder || '', bank: d.bank || '',
        network: d.network || '', currency: d.currency || '', qr_url: d.qr_url || '', countries: (m.countries || []).join(', '), active: !!m.active, visible: m.visible !== false, sort: m.sort || 0 };
    }
    this.modal.set(true);
  }

  private body() {
    const f = this.f;
    const clean = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).filter(([, v]) => String(v || '').trim()));
    const body: any = {
      names: clean(f.names), instructions: clean(f.instructions), active: !!f.active, visible: !!f.visible, sort: Number(f.sort) || 0,
      countries: String(f.countries || '').split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter(Boolean),
    };
    if (!this.isGateway()) body.details = { account: f.account, holder: f.holder, bank: f.bank, network: f.network, currency: f.currency, qr_url: f.qr_url };
    if (!this.editing()) { body.id = f.id.trim(); body.type = f.type; }
    return body;
  }
  async save() {
    const r = await this.act.run(() => (this.editing() ? this.api.patch(`/api/payment-methods/${this.f.id}`, this.body()) : this.api.post('/api/payment-methods', this.body())), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
  async remove() {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/payment-methods/${this.f.id}`), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
}
