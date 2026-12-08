import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

// Rotación de IPs de los nodos: cada nodo rota su IP de salida a diario y cambia la de entrada si Rusia la bloquea
// (script infra/nodos/rotar-ip.sh). Aquí se registra cada nodo (su clave), el token de GoDaddy y se ve qué pasó.
@Component({
  selector: 'app-ip-rotation',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <h1 class="text-2xl grow">🔁 {{ 'ipr.title' | t }}</h1>
      <button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button>
      @if (canEdit) { <button class="btn btn-primary btn-sm" (click)="form.set({ name: '', domain: 'carlosvm.me', record: '' })">+ {{ 'ipr.add' | t }}</button> }
    </div>
    <p class="text-sm opacity-70 mb-3">{{ 'ipr.hint' | t }}</p>

    <div class="card bg-base-100 shadow mb-4"><div class="card-body p-4 gap-2">
      <div class="font-semibold">🌐 {{ 'ipr.dns' | t }} @if (dns()?.configured) { <span class="badge badge-success badge-sm">{{ 'ipr.dnsOn' | t }}</span> } @else { <span class="badge badge-warning badge-sm">{{ 'ipr.dnsOff' | t }}</span> }</div>
      <p class="text-xs opacity-70">{{ 'ipr.dnsHint' | t }}</p>
      @if (canEdit) { <div class="join"><input type="password" class="input input-bordered input-sm join-item grow" autocomplete="off" [placeholder]="'ipr.dnsPh' | t" [(ngModel)]="token" /><button class="btn btn-sm join-item" [disabled]="!token" (click)="saveToken()">{{ 'common.save' | t }}</button></div> }
    </div></div>

    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th>{{ 'ipr.node' | t }}</th><th>{{ 'ipr.entry' | t }}</th><th>{{ 'ipr.exit' | t }}</th><th>{{ 'ipr.last' | t }}</th><th></th></tr></thead>
        <tbody>
          @for (a of agents(); track a.id) {
            <tr class="hover cursor-pointer" (click)="open.set(open() === a.id ? '' : a.id)">
              <td><div class="font-medium">{{ a.name }}</div><div class="text-xs opacity-60">{{ a.record ? a.record + '.' + a.domain : '—' }}</div></td>
              <td class="mono text-xs">{{ a.entry_ip || '—' }}@if (a.entry_blocked_at) { <span class="badge badge-error badge-xs ms-1">{{ 'ipr.blocked' | t }}</span> }</td>
              <td class="mono text-xs">{{ a.exit_ip || '—' }}</td>
              <td class="text-xs">@if (a.last_event) { {{ a.last_event.detail || a.last_event.type }}<div class="opacity-60">{{ i18n.date(a.last_event.at) }}</div> } @else { <span class="opacity-60">{{ 'ipr.never' | t }}</span> }</td>
              <td class="whitespace-nowrap">@if (canEdit) { <button class="btn btn-xs" (click)="$event.stopPropagation(); newKey(a)">🔑</button> <button class="btn btn-xs btn-ghost text-error" (click)="$event.stopPropagation(); remove(a)">✕</button> }</td>
            </tr>
            @if (open() === a.id) {
              <tr><td colspan="5" class="bg-base-200 text-xs">@for (h of a.history || []; track $index) { <div>{{ i18n.date(h.at) }} · {{ h.type }} · {{ h.detail }}</div> } @empty { {{ 'ipr.never' | t }} }</td></tr>
            }
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>

    @if (form(); as f) {
      <div class="modal modal-open" (click)="form.set(null)"><div class="modal-box" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ 'ipr.add' | t }}</h3>
        <label class="form-control mb-2"><span class="label-text">{{ 'ipr.node' | t }}</span><input class="input input-bordered" placeholder="Finland-16" [(ngModel)]="f.name" /></label>
        <div class="grid grid-cols-2 gap-2">
          <label class="form-control"><span class="label-text">{{ 'ipr.record' | t }}</span><input class="input input-bordered" placeholder="srv-finland-16" [(ngModel)]="f.record" /></label>
          <label class="form-control"><span class="label-text">{{ 'ipr.domain' | t }}</span><input class="input input-bordered" placeholder="carlosvm.me" [(ngModel)]="f.domain" /></label>
        </div>
        <div class="modal-action"><button class="btn" (click)="form.set(null)">{{ 'common.cancel' | t }}</button><button class="btn btn-primary" [disabled]="!f.name" (click)="create(f)">{{ 'common.create' | t }}</button></div>
      </div></div>
    }
    @if (key(); as k) {
      <div class="modal modal-open"><div class="modal-box max-w-2xl">
        <h3 class="font-bold text-lg mb-2">🔑 {{ 'ipr.keyTitle' | t }}</h3>
        <p class="text-sm mb-2">{{ 'ipr.keyHint' | t }}</p>
        <div class="mono text-sm break-all bg-base-200 p-2 rounded">{{ k }}</div>
        <p class="text-sm mt-3 mb-1">{{ 'ipr.install' | t }}</p>
        <pre class="text-xs bg-base-200 p-2 rounded whitespace-pre-wrap">{{ cmds(k) }}</pre>
        <div class="modal-action"><button class="btn" (click)="copy(k)">📋 {{ 'ipr.copy' | t }}</button><button class="btn btn-primary" (click)="key.set('')">{{ 'ipr.saved' | t }}</button></div>
      </div></div>
    }`,
})
export class IpRotation implements OnInit {
  private api = inject(Api); private act = inject(Act); auth = inject(Auth); i18n = inject(I18n);
  canEdit = this.auth.can('settings/servers', 'update');
  agents = signal<any[]>([]); dns = signal<any>(null); form = signal<any>(null); key = signal(''); open = signal(''); token = '';
  async ngOnInit() { await this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/node-agents')); if (r) { this.agents.set(r.agents); this.dns.set(r.dns); } }
  async create(f: any) { const r = await this.act.run(() => this.api.post('/api/node-agents', f), 'common.saved'); if (r) { this.form.set(null); this.key.set(r.key); await this.load(); } }
  async newKey(a: any) { if (!confirm(this.i18n.t('ipr.newKeyAsk'))) return; const r = await this.act.run(() => this.api.post(`/api/node-agents/${a.id}/key`, {})); if (r) this.key.set(r.key); }
  async remove(a: any) { if (!confirm(this.i18n.t('common.confirm'))) return; const r = await this.act.run(() => this.api.delete(`/api/node-agents/${a.id}`)); if (r) await this.load(); }
  async saveToken() { const r = await this.act.run(() => this.api.put('/api/node-agents/dns-token', { token: this.token }), 'common.saved'); if (r) { this.token = ''; this.dns.set(r); } }
  cmds = (k: string) => `scp infra/nodos/rotar-ip.sh root@<IP_DEL_NODO>:/root/\nssh root@<IP_DEL_NODO> 'bash /root/rotar-ip.sh instalar'\n# en el nodo: nano /etc/carlosvpn/rotar-ip.conf → UPCLOUD_TOKEN=… y NODE_KEY=${k}\nssh root@<IP_DEL_NODO> 'carlosvpn-rotar-ip probar'`;
  copy(k: string) { navigator.clipboard?.writeText(k).catch(() => {}); }
}
