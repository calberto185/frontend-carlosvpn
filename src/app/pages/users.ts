import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-users',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex items-center gap-2 mb-4"><h1 class="text-2xl grow">{{ 'users.title' | t }}</h1>
      @if (auth.isAdmin()) { <button class="btn btn-primary btn-sm" (click)="open()">+ {{ 'users.new' | t }}</button> }</div>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr><th>{{ 'common.email' | t }}</th><th>{{ 'users.role' | t }}</th><th>{{ 'common.status' | t }}</th><th>{{ 'common.language' | t }}</th><th>2FA</th></tr></thead>
        <tbody>@for (u of list(); track u.id) {
          <tr><td>{{ u.email }}<div class="text-xs opacity-60">{{ u.name }}</div></td><td><span class="badge badge-outline">{{ u.role }}</span></td>
            <td><span class="badge" [class]="u.status === 'active' ? 'badge-success' : 'badge-ghost'">{{ u.status }}</span></td><td>{{ u.language || '—' }}</td>
            <td>@if (u.mfa_enabled) { <span class="badge badge-success badge-sm">🔐</span>
                @if (auth.isAdmin() && u.id !== auth.user()?.id) { <button class="btn btn-ghost btn-xs text-error" [title]="'mfa.resetHelp' | t" (click)="resetMfa(u)">{{ 'mfa.reset' | t }}</button> }
              } @else { <span class="opacity-40">—</span> }</td></tr>
        } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }</tbody>
      </table>
    </div>

    @if (modal()) {
      <div class="modal modal-open" (click)="!temp() && modal.set(false)"><div class="modal-box" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ 'users.new' | t }}</h3>
        @if (!temp()) {
          <div class="grid gap-3">
            <label class="form-control"><span class="label-text">{{ 'common.email' | t }}</span><input class="input input-bordered" type="email" [(ngModel)]="f.email" /></label>
            <label class="form-control"><span class="label-text">{{ 'common.name' | t }}</span><input class="input input-bordered" [(ngModel)]="f.name" /></label>
            <label class="form-control"><span class="label-text">{{ 'users.role' | t }}</span><select class="select select-bordered" [(ngModel)]="f.role">@for (r of roles(); track r.name) { <option [value]="r.name">{{ r.label }} ({{ r.name }})</option> }</select></label>
            <label class="form-control"><span class="label-text">{{ 'common.language' | t }}</span><select class="select select-bordered" [(ngModel)]="f.language">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}</option> }</select></label>
          </div>
          <div class="modal-action"><button class="btn" (click)="modal.set(false)">{{ 'common.cancel' | t }}</button><button class="btn btn-primary" (click)="create()" [disabled]="!f.email || !f.role">{{ 'common.create' | t }}</button></div>
        } @else {
          <div class="alert alert-warning text-sm mb-3">{{ 'users.tempHint' | t }}</div>
          <div class="text-xs opacity-60">{{ 'users.tempPassword' | t }}</div>
          <div class="flex gap-2"><code class="mono bg-base-200 rounded p-2 grow select-all">{{ temp() }}</code><button class="btn btn-sm" (click)="act.copy(temp())">{{ 'common.copy' | t }}</button></div>
          <div class="modal-action"><button class="btn btn-primary" (click)="done()">{{ 'common.close' | t }}</button></div>
        }
      </div></div>
    }`,
})
export class Users implements OnInit {
  private api = inject(Api);
  act = inject(Act); auth = inject(Auth); i18n = inject(I18n);
  langs = LANGS;
  list = signal<any[]>([]); roles = signal<any[]>([]); modal = signal(false); temp = signal('');
  f: any = { email: '', name: '', role: 'support', language: 'es' };
  ngOnInit() { this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/users')); if (r) this.list.set(r.users); }
  async open() {
    this.f = { email: '', name: '', role: 'support', language: this.i18n.lang() }; this.temp.set('');
    const r = await this.act.run(() => this.api.get('/api/roles'));
    this.roles.set(r ? r.roles : []);
    this.modal.set(true);
  }
  async create() {
    const r = await this.act.run(() => this.api.post('/api/users', this.f));
    if (r) { this.temp.set(r.temporary_password); this.load(); }
  }
  done() { this.temp.set(''); this.modal.set(false); }
  // Perdió el teléfono y los códigos de recuperación: se le quita el 2FA y se cierran sus sesiones.
  async resetMfa(u: any) {
    if (!confirm(`${this.i18n.t('mfa.resetConfirm')} ${u.email}`)) return;
    if (await this.act.run(() => this.api.post(`/api/users/${u.id}/mfa-reset`), 'common.saved')) this.load();
  }
}
