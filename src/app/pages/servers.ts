import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-servers',
  imports: [TPipe],
  template: `
    <h1 class="text-2xl mb-1">{{ 'panels.title' | t }}</h1>
    <p class="text-sm opacity-60 mb-4">{{ 'panels.cliHint' | t }}</p>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table">
        <thead><tr><th>{{ 'common.name' | t }}</th><th>{{ 'panels.provider' | t }}</th><th>{{ 'panels.apiUrl' | t }}</th><th>{{ 'panels.token' | t }}</th><th></th></tr></thead>
        <tbody>
          @for (p of list(); track p.id) {
            <tr>
              <td><div class="font-medium">{{ p.name }}</div><div class="text-xs opacity-60 mono">{{ p.id }}</div></td>
              <td>{{ p.provider }}</td><td class="text-xs mono">{{ p.api_url || '—' }}</td>
              <td><span class="badge" [class]="p.has_token ? 'badge-success' : 'badge-ghost'">{{ p.has_token ? ('panels.hasToken' | t) : ('panels.noToken' | t) }}</span>
                @if (p.api_ok === true) { <span class="badge badge-success badge-outline ms-1">{{ 'panels.ok' | t }}</span> } @else if (p.api_ok === false) { <span class="badge badge-error badge-outline ms-1">{{ 'panels.fail' | t }}</span> }</td>
              <td class="text-end">@if (auth.can('remnawave', 'view') && p.has_token && p.provider === 'remnawave') { <button class="btn btn-sm" (click)="check(p.id)">{{ 'panels.check' | t }}</button> <button class="btn btn-sm btn-ghost" (click)="nodes(p.id)">{{ 'panels.nodes' | t }}</button> }</td>
            </tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (result(); as r) {
      <div class="card bg-base-100 shadow mt-4"><div class="card-body gap-1">
        <h3 class="font-semibold">{{ cur() }} — {{ r.ok ? ('panels.ok' | t) : ('panels.fail' | t) }}</h3>
        @for (c of entries(r.checks); track c[0]) {
          <div class="text-sm"><span class="badge badge-sm me-2" [class]="c[1].ok ? 'badge-success' : 'badge-error'">{{ c[1].ok ? 'OK' : '✕' }}</span>{{ 'panels.' + (c[0] === 'health' ? 'health' : c[0] === 'stats' ? 'stats' : c[0]) | t }}
            @if (c[1].ok && num(c[1].value) !== null) { <span class="opacity-60">({{ c[1].value }})</span> } @if (!c[1].ok) { <span class="text-error">{{ c[1].error }}</span> }</div>
        }
      </div></div>
    }

    @if (nodeList().length) {
      <div class="overflow-x-auto bg-base-100 rounded-box shadow mt-4"><table class="table table-sm">
        <thead><tr><th>{{ 'panels.nodes' | t }} ({{ cur() }})</th><th>{{ 'common.status' | t }}</th><th></th></tr></thead>
        <tbody>@for (n of nodeList(); track n.uuid) {
          <tr><td>{{ n.name }} <span class="opacity-60 text-xs">{{ n.address }}</span></td>
            <td><span class="badge" [class]="n.isConnected ? 'badge-success' : 'badge-error'">{{ n.isConnected ? ('panels.connected' | t) : '✕' }}</span>@if (n.isDisabled) { <span class="badge badge-ghost ms-1">off</span> }</td>
            <td class="text-end">@if (auth.can('remnawave', 'update')) { <button class="btn btn-xs" (click)="nodeAct(n.uuid, 'restart')">{{ 'panels.restart' | t }}</button>
              @if (n.isDisabled) { <button class="btn btn-xs btn-success" (click)="nodeAct(n.uuid, 'enable')">{{ 'panels.enable' | t }}</button> } @else { <button class="btn btn-xs btn-warning" (click)="nodeAct(n.uuid, 'disable')">{{ 'panels.disable' | t }}</button> } }</td></tr>
        }</tbody></table></div>
    }`,
})
export class Servers implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  list = signal<any[]>([]); result = signal<any>(null); nodeList = signal<any[]>([]); cur = signal('');
  entries = (o: Record<string, any>) => Object.entries(o || {});
  num = (v: unknown) => (typeof v === 'number' ? v : null);
  ngOnInit() { this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/panels')); if (r) this.list.set(r.panels); }
  async check(id: string) { this.cur.set(id); const r = await this.act.run(() => this.api.get('/api/remna/check', { panel: id })); if (r) { this.result.set(r); this.load(); } }
  async nodes(id: string) { this.cur.set(id); const r = await this.act.run(() => this.api.get('/api/remna/nodes', { panel: id })); if (r) this.nodeList.set(r.nodes); }
  async nodeAct(uuid: string, a: string) {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.post(`/api/remna/nodes/${encodeURIComponent(uuid)}/${a}?panel=${encodeURIComponent(this.cur())}`), 'common.saved');
    if (r) this.nodes(this.cur());
  }
}
