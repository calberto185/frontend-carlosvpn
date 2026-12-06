import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Realtime } from '../core/realtime';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const GROUPS = ['system', 'bots', 'channels', 'panels', 'nodes', 'certs'];

// Panel → Estado del sistema: lo que vigila el backend (paneles, nodos, bots, correo, copias, disco, certificados),
// los avisos a los admins y sus ajustes.
@Component({
  selector: 'app-monitor',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">🛡 {{ 'mon.title' | t }}</h1>
      <button class="btn btn-sm" [disabled]="busy()" (click)="runNow()">↻ {{ 'mon.run' | t }}</button>
      @if (canEdit) { <button class="btn btn-sm" (click)="test()">🧪 {{ 'mon.test' | t }}</button> }
    </div>
    @if (d(); as d) {
      <div class="stats shadow mb-4 w-full bg-base-100">
        <div class="stat"><div class="stat-title">{{ 'mon.ok' | t }}</div><div class="stat-value text-success">{{ count().ok }}</div></div>
        <div class="stat"><div class="stat-title">{{ 'mon.fail' | t }}</div><div class="stat-value" [class.text-error]="count().fail > 0">{{ count().fail }}</div></div>
        <div class="stat"><div class="stat-title">{{ 'mon.unknown' | t }}</div><div class="stat-value opacity-60">{{ count().unknown }}</div></div>
        <div class="stat"><div class="stat-title">{{ 'mon.lastRun' | t }}</div><div class="stat-value text-base">{{ when(d.settings.last_run) }}</div></div>
      </div>
      @if (!d.settings.enabled) { <div class="alert alert-warning mb-4 text-sm">{{ 'mon.disabled' | t }}</div> }
      <div class="grid gap-4 lg:grid-cols-3">
        <div class="lg:col-span-2 space-y-4">
          @for (g of groups(); track g.k) {
            <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
              <div class="font-semibold">{{ 'mon.g.' + g.k | t }}</div>
              @for (c of g.rows; track c.key) {
                <div class="flex items-start gap-3 py-1 border-b border-base-200 last:border-0" [class.opacity-60]="c.muted">
                  <span class="mt-1.5 h-3 w-3 rounded-full shrink-0" [class]="c.ok === true ? 'bg-success' : c.ok === false ? 'bg-error' : 'bg-base-300'"></span>
                  <div class="grow min-w-0">
                    <div class="font-medium">{{ c.title }} @if (c.muted) { <span class="badge badge-ghost badge-sm">🔕 {{ 'mon.muted' | t }}</span> }</div>
                    <div class="text-sm opacity-70 break-words">{{ c.detail }}</div>
                    @if (c.ok === false) { <div class="text-xs text-error">{{ 'mon.since' | t }} {{ when(c.since) }}</div> }
                  </div>
                  @if (canEdit) { <button class="btn btn-ghost btn-xs" [title]="(c.muted ? 'mon.unmute' : 'mon.mute') | t" (click)="mute(c)">{{ c.muted ? '🔔' : '🔕' }}</button> }
                </div>
              }
            </div></div>
          } @empty { <div class="card bg-base-100 shadow"><div class="card-body text-sm opacity-70">{{ 'mon.empty' | t }}</div></div> }
        </div>
        <div class="space-y-4">
          <div class="card bg-base-100 shadow"><div class="card-body gap-3">
            <div class="font-semibold">{{ 'mon.settings' | t }}</div>
            <label class="label cursor-pointer justify-start gap-3"><input type="checkbox" class="toggle toggle-success" [(ngModel)]="s.enabled" [disabled]="!canEdit" /><span>{{ 'mon.enabled' | t }}</span></label>
            @for (f of fields; track f.k) {
              <label class="form-control"><span class="label-text">{{ f.l | t }}</span><input type="number" class="input input-bordered input-sm w-32" [(ngModel)]="s[f.k]" [disabled]="!canEdit" /></label>
            }
            @if (canEdit) { <button class="btn btn-primary btn-sm" (click)="save()">{{ 'common.save' | t }}</button> }
            <div class="text-xs opacity-70">{{ 'mon.channelsHelp' | t }}</div>
          </div></div>
          <div class="card bg-base-100 shadow"><div class="card-body gap-2 text-sm">
            <div class="font-semibold">🌐 {{ 'mon.externalTitle' | t }}</div>
            <div class="opacity-80">{{ 'mon.externalHelp' | t }}</div>
            <code class="text-xs break-all">https://vpn.carlosvm.me/health</code>
            <a class="link link-primary text-xs" href="https://uptimerobot.com" target="_blank" rel="noopener">uptimerobot.com ↗</a>
          </div></div>
        </div>
      </div>
    }
  `,
})
export class Monitor implements OnInit, OnDestroy {
  private api = inject(Api); private rt = inject(Realtime); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canEdit = this.auth.can('monitor', 'update');
  d = signal<any>(null); busy = signal(false);
  s: any = {};
  fields = [{ k: 'interval_min', l: 'mon.interval' }, { k: 'realert_hours', l: 'mon.realert' }, { k: 'disk_pct', l: 'mon.disk' }, { k: 'cert_days', l: 'mon.cert' }, { k: 'backup_hours', l: 'mon.backup' }];
  private sub?: Subscription; private timer: any;
  groups = computed(() => { const d = this.d(); if (!d) return []; return GROUPS.map((k) => ({ k, rows: d.checks.filter((c: any) => c.group === k) })).filter((g) => g.rows.length); });
  count = computed(() => { const c = this.d()?.checks || []; return { ok: c.filter((x: any) => x.ok === true).length, fail: c.filter((x: any) => x.ok === false && !x.muted).length, unknown: c.filter((x: any) => x.ok === null).length }; });
  when = (v: any) => { if (!v) return '—'; try { return new Intl.DateTimeFormat(this.i18n.lang(), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v)); } catch { return String(v); } };

  async ngOnInit() {
    await this.load();
    this.rt.start();
    this.sub = this.rt.events.subscribe((e: any) => { if (e.type === 'monitor') this.load(true); });
    this.timer = setInterval(() => this.load(true), 60000);
  }
  ngOnDestroy() { this.sub?.unsubscribe(); clearInterval(this.timer); }
  private take(r: any, keepForm = false) { this.d.set(r); if (!keepForm) this.s = { ...r.settings }; }
  async load(quiet = false) {
    if (quiet) { try { this.take(await this.api.get('/api/monitor'), true); } catch { /* reintenta */ } return; }
    const r = await this.act.run(() => this.api.get('/api/monitor')); if (r) this.take(r);
  }
  async runNow() { this.busy.set(true); const r = await this.act.run(() => this.api.post('/api/monitor/run')); this.busy.set(false); if (r) this.take(r, true); }
  async test() { await this.act.run(() => this.api.post('/api/monitor/test'), 'mon.testSent'); }
  async mute(c: any) { const r = await this.act.run(() => this.api.post('/api/monitor/mute', { key: c.key, muted: !c.muted })); if (r) this.take(r, true); }
  async save() {
    const b: any = { enabled: !!this.s.enabled }; for (const f of this.fields) b[f.k] = Number(this.s[f.k]);
    const r = await this.act.run(() => this.api.put('/api/monitor', b), 'common.saved'); if (r) this.take(r);
  }
}
