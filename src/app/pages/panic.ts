import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Realtime } from '../core/realtime';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

// Reportes de «el VPN no funciona» (botón de pánico de los clientes): por servidor, con diagnóstico y respuesta al cliente.
@Component({
  selector: 'app-panic',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <h1 class="text-2xl grow">🚨 {{ 'pr.title' | t }}</h1>
      <select class="select select-bordered select-sm" [ngModel]="state()" (ngModelChange)="state.set($event); load()"><option value="open">{{ 'pr.open' | t }}</option><option value="">{{ 'common.all' | t }}</option></select>
      <button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button>
    </div>
    <p class="text-sm opacity-70 mb-3">{{ 'pr.hint' | t }}</p>
    @if (byNode().length) {
      <div class="flex flex-wrap gap-2 mb-3">@for (g of byNode(); track g.node) {
        <div class="badge badge-lg gap-2" [class.badge-error]="g.n >= 3" [class.badge-warning]="g.n < 3">{{ g.node || '—' }}: {{ g.n }}
          @if (canEdit) { <button class="btn btn-xs btn-ghost" (click)="resolveAll(g.node)">✅ {{ 'pr.resolveAll' | t }}</button> }</div> }</div>
    }
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th>{{ 'pr.when' | t }}</th><th>{{ 'pay.client' | t }}</th><th>{{ 'pr.problem' | t }}</th><th>{{ 'pr.diag' | t }}</th><th></th></tr></thead>
        <tbody>
          @for (r of list(); track r.id) {
            <tr>
              <td class="whitespace-nowrap text-xs">{{ i18n.date(r.createdAt) }}@if (r.repeats) { <span class="badge badge-xs ms-1">×{{ r.repeats + 1 }}</span> }<div class="opacity-60">{{ r.via }}</div></td>
              <td>@if (r.client) { <a class="link" [routerLink]="['/clients', r.client.id]">{{ r.client.name }}</a><div class="text-xs opacity-60">{{ r.client.telegram_username ? '@' + r.client.telegram_username : r.client.whatsapp || r.client.email }}</div> }</td>
              <td class="text-sm">{{ 'pr.k.' + r.kind | t }}@if (r.node) { <div class="text-xs">🖥 {{ r.node }}</div> }@if (r.app) { <div class="text-xs">📱 {{ r.app }}</div> }@if (r.note) { <div class="text-xs opacity-70 whitespace-pre-line">{{ r.note }}</div> }</td>
              <td><span class="badge badge-sm" [class.badge-error]="r.diagnosis === 'ok'" [class.badge-ghost]="r.diagnosis !== 'ok'">{{ 'pr.d.' + r.diagnosis | t }}</span></td>
              <td class="whitespace-nowrap">@if (r.state === 'open' && canEdit) {
                <div class="join"><input class="input input-bordered input-xs join-item w-40" [placeholder]="'pr.answer' | t" [(ngModel)]="answers[r.id]" /><button class="btn btn-xs btn-success join-item" (click)="resolve(r)">✅</button></div>
              } @else if (r.state === 'resolved') { <span class="text-xs opacity-60">✅ {{ r.resolved_by }}</span> }</td>
            </tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>`,
})
export class Panic implements OnInit, OnDestroy {
  private api = inject(Api); private act = inject(Act); private rt = inject(Realtime); auth = inject(Auth); i18n = inject(I18n);
  canEdit = this.auth.can('messages', 'update');
  list = signal<any[]>([]); state = signal('open'); answers: Record<string, string> = {};
  byNode = computed(() => { const m = new Map<string, number>(); for (const r of this.list()) if (r.state === 'open') m.set(r.node || '', (m.get(r.node || '') || 0) + 1); return [...m].map(([node, n]) => ({ node, n })).sort((a, b) => b.n - a.n); });
  private sub: Subscription | null = null;
  async ngOnInit() { await this.load(); this.sub = this.rt.events.subscribe((e: any) => { if (e.type === 'panic') this.load(true); }); }
  ngOnDestroy() { this.sub?.unsubscribe(); }
  async load(silent = false) {
    const r = silent ? await this.api.get('/api/panic', { state: this.state() }).catch(() => null) : await this.act.run(() => this.api.get('/api/panic', { state: this.state() }));
    if (r) this.list.set(r.reports);
  }
  async resolve(r: any) { const x = await this.act.run(() => this.api.post(`/api/panic/${r.id}/resolve`, { message: this.answers[r.id] || '' }), 'common.saved'); if (x) await this.load(); }
  async resolveAll(node: string) { if (!confirm(this.i18n.t('pr.resolveAllAsk'))) return; const x = await this.act.run(() => this.api.post('/api/panic/resolve-all', { node }), 'common.saved'); if (x) await this.load(); }
}
