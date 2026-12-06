import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { TPipe } from '../i18n/i18n';

const SCREENS = [
  { key: 'dashboard', label: 'nav.dashboard' }, { key: 'clients', label: 'nav.clients' }, { key: 'subscriptions', label: 'nav.subscriptions' },
  { key: 'settings/plans', label: 'nav.plans' }, { key: 'settings/servers', label: 'nav.panels' }, { key: 'remnawave', label: 'Remnawave' },
  { key: 'activity', label: 'nav.activity' }, { key: 'users', label: 'nav.users' }, { key: 'roles', label: 'nav.roles' },
  { key: 'payments', label: 'nav.payments' }, { key: 'settings/payment-methods', label: 'nav.methods' }, { key: 'settings/countries', label: 'nav.countries' },
  { key: 'notifications', label: 'nav.notifications' }, { key: 'settings/general', label: 'nav.settings' },
  { key: 'messages', label: 'nav.messages' }, { key: 'settings/shop', label: 'nav.shop' }, { key: 'settings/whatsapp', label: 'nav.whatsapp' }, { key: 'settings/telegram', label: 'nav.telegram' }, { key: 'settings/email', label: 'nav.email' }, { key: 'monitor', label: 'nav.monitor' }, { key: 'calendar', label: 'nav.calendar' }, { key: 'settings/legal', label: 'nav.legal' }, { key: 'campaigns', label: 'nav.campaigns' }, { key: 'apidocs', label: 'nav.api' }, { key: 'reports', label: 'nav.reports' }, { key: 'finance', label: 'nav.finance' }, { key: 'promotions', label: 'nav.promotions' }, { key: 'usage', label: 'nav.usage' },
];
const ACTIONS = ['view', 'create', 'update', 'delete'];

@Component({
  selector: 'app-roles',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex items-center gap-2 mb-4"><h1 class="text-2xl grow">{{ 'roles.title' | t }}</h1>
      @if (auth.isAdmin()) { <button class="btn btn-primary btn-sm" (click)="open()">+ {{ 'roles.new' | t }}</button> }</div>
    @if (!auth.isAdmin()) { <div class="alert alert-info mb-3 text-sm">{{ 'roles.adminOnly' | t }}</div> }
    <div class="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      @for (r of list(); track r.id) {
        <div class="card bg-base-100 shadow"><div class="card-body gap-2 p-4">
          <div class="flex items-center gap-2"><h3 class="font-semibold grow">{{ r.label }} <span class="opacity-50 text-xs mono">{{ r.name }}</span></h3>
            <span class="badge" [class]="r.isSystem ? 'badge-primary' : 'badge-ghost'">{{ r.isSystem ? ('roles.system' | t) : ('roles.custom' | t) }}</span></div>
          <p class="text-sm opacity-70">{{ r.description }}</p>
          <div class="flex flex-wrap gap-1">@for (k of r.allowedRoutes; track k) { <span class="badge badge-sm badge-outline">{{ k }}</span> }</div>
          @if (auth.isAdmin() && r.name !== 'admin') { <div class="card-actions justify-end"><button class="btn btn-sm" (click)="open(r)">{{ 'common.edit' | t }}</button></div> }
        </div></div>
      }
    </div>

    @if (modal()) {
      <div class="modal modal-open" (click)="modal.set(false)"><div class="modal-box max-w-3xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ editId() ? f.label : ('roles.new' | t) }}</h3>
        <div class="grid gap-3 sm:grid-cols-2 mb-3">
          @if (!editId()) { <label class="form-control"><span class="label-text">{{ 'common.name' | t }} (a-z, 0-9, _)</span><input class="input input-bordered" [(ngModel)]="f.name" maxlength="32" /></label> }
          <label class="form-control"><span class="label-text">{{ 'roles.label' | t }}</span><input class="input input-bordered" [(ngModel)]="f.label" /></label>
        </div>
        <div class="overflow-x-auto"><table class="table table-sm">
          <thead><tr><th>{{ 'roles.screen' | t }}</th>@for (a of actions; track a) { <th class="text-center">{{ 'perm.' + a | t }}</th> }</tr></thead>
          <tbody>@for (s of screens; track s.key) {
            <tr><td>{{ s.label | t }}</td>@for (a of actions; track a) { <td class="text-center"><input type="checkbox" class="checkbox checkbox-sm" [checked]="!!f.perms[s.key]?.[a]" (change)="toggle(s.key, a)" /></td> }</tr>
          }</tbody></table></div>
        <div class="modal-action">
          @if (editId() && !isSystem()) { <button class="btn btn-outline btn-error me-auto" (click)="remove()">{{ 'common.delete' | t }}</button> }
          <button class="btn" (click)="modal.set(false)">{{ 'common.cancel' | t }}</button>
          <button class="btn btn-primary" (click)="save()" [disabled]="!f.label.trim() || (!editId() && !f.name.trim())">{{ 'common.save' | t }}</button>
        </div>
      </div></div>
    }`,
})
export class Roles implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth);
  screens = SCREENS; actions = ACTIONS;
  list = signal<any[]>([]); modal = signal(false); editId = signal(''); isSystem = signal(false);
  f: any = { name: '', label: '', perms: {} };
  ngOnInit() { this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/roles')); if (r) this.list.set(r.roles); }
  open(r?: any) {
    this.editId.set(r?.id || ''); this.isSystem.set(!!r?.isSystem);
    this.f = r ? { name: r.name, label: r.label, perms: JSON.parse(JSON.stringify(r.routePermissions || {})) } : { name: '', label: '', perms: {} };
    this.modal.set(true);
  }
  toggle(screen: string, a: string) { const p = (this.f.perms[screen] ||= {}); p[a] = !p[a]; if (a !== 'view' && p[a]) p['view'] = true; if (a === 'view' && !p[a]) for (const x of ACTIONS) p[x] = false; }
  async save() {
    const body: any = { label: this.f.label.trim(), routePermissions: this.f.perms };
    if (!this.editId()) body.name = this.f.name.trim();
    const r = await this.act.run(() => (this.editId() ? this.api.patch(`/api/roles/${this.editId()}`, body) : this.api.post('/api/roles', body)), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
  async remove() {
    if (!confirm('¿OK?')) return;
    const r = await this.act.run(() => this.api.delete(`/api/roles/${this.editId()}`), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
}
