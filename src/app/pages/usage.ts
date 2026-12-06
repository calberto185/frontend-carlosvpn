import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const FLAG: Record<string, { icon: string; cls: string }> = {
  abuse: { icon: '🚨', cls: 'badge-error' }, traffic: { icon: '📶', cls: 'badge-warning' }, devices: { icon: '📱', cls: 'badge-warning' },
  never: { icon: '🆕', cls: 'badge-info' }, inactive: { icon: '💤', cls: 'badge-ghost' },
};

// Panel → Uso de clientes: consumo (hoy, 7 días, periodo), conexión, nodo, app, dispositivos y banderas de atención.
@Component({
  selector: 'app-usage',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">📈 {{ 'use.title' | t }}</h1>
      @if (d()?.last_check) { <span class="text-xs opacity-60">{{ 'use.lastCheck' | t }} {{ when(d().last_check) }}</span> }
      <select class="select select-bordered select-sm" [ngModel]="days()" (ngModelChange)="days.set(+$event); load()">@for (n of [7, 30, 90]; track n) { <option [value]="n">{{ n }} {{ 'use.days' | t }}</option> }</select>
      @if (canEdit) { <button class="btn btn-sm" (click)="refresh()">🔄 {{ 'use.refresh' | t }}</button> <button class="btn btn-sm btn-ghost" (click)="showCfg = !showCfg">⚙️</button> }
    </div>

    @if (showCfg && d(); as x) {
      <div class="card bg-base-100 shadow mb-4"><div class="card-body p-4 gap-3">
        <div class="flex flex-wrap gap-4 items-end">
          <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="cfg.enabled" /><span class="label-text">{{ 'use.cfg.enabled' | t }}</span></label>
          <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="cfg.alerts" /><span class="label-text">{{ 'use.cfg.alerts' | t }}</span></label>
          <label class="form-control w-36"><span class="label-text text-xs">{{ 'use.cfg.abuse' | t }}</span><input type="number" class="input input-bordered input-sm" [(ngModel)]="cfg.abuse_gb_day" /></label>
          <label class="form-control w-36"><span class="label-text text-xs">{{ 'use.cfg.near' | t }}</span><input type="number" class="input input-bordered input-sm" [(ngModel)]="cfg.near_limit_pct" /></label>
          <label class="form-control w-36"><span class="label-text text-xs">{{ 'use.cfg.inactive' | t }}</span><input type="number" class="input input-bordered input-sm" [(ngModel)]="cfg.inactive_days" /></label>
          <label class="form-control w-36"><span class="label-text text-xs">{{ 'use.cfg.interval' | t }}</span><input type="number" class="input input-bordered input-sm" [(ngModel)]="cfg.interval_min" /></label>
          <button class="btn btn-primary btn-sm" (click)="saveCfg()">{{ 'common.save' | t }}</button>
        </div>
        <p class="text-xs opacity-60">{{ 'use.cfg.help' | t }}</p>
      </div></div>
    }

    @if (d(); as x) {
      <div class="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-8 mb-4">
        @for (k of kpis(); track k.key) {
          <button class="stat bg-base-100 rounded-box shadow py-3 px-4 text-left" [class.ring-2]="flag() === k.flag && k.flag" [class.ring-primary]="flag() === k.flag && k.flag" (click)="k.flag && flag.set(flag() === k.flag ? '' : k.flag)">
            <div class="stat-title text-xs">{{ 'use.k.' + k.key | t }}</div><div class="stat-value text-xl" [class]="k.cls">{{ k.value }}</div></button>
        }
      </div>
      <div class="card bg-base-100 shadow mb-4"><div class="card-body p-4">
        <div class="font-semibold mb-2">{{ 'use.chart' | t }} · {{ bytes(x.kpis.period) }}</div>
        <div class="flex items-end gap-[2px] h-32">
          @for (p of x.series; track p.day; let i = $index) {
            <div class="flex-1 flex flex-col justify-end h-full" [title]="p.day + ': ' + bytes(p.bytes)"><div class="bg-primary rounded-t" [style.height.%]="pct(p.bytes, x.series)" [style.min-height.px]="p.bytes ? 2 : 0"></div>
              @if (x.series.length <= 14 || i % 5 === 0) { <div class="text-[10px] opacity-60 text-center">{{ p.day.slice(8) }}</div> }</div>
          }
        </div>
      </div></div>

      <div class="flex flex-wrap gap-2 mb-2 items-center">
        <input class="input input-bordered input-sm w-56" [placeholder]="'use.search' | t" [(ngModel)]="q" />
        @for (f of flagKeys; track f) { <button class="badge gap-1 cursor-pointer" [class]="flag() === f ? 'badge-primary' : 'badge-outline'" (click)="flag.set(flag() === f ? '' : f)">{{ flagIcon(f) }} {{ 'use.f.' + f | t }}</button> }
        <span class="grow"></span>
        <select class="select select-bordered select-xs" [(ngModel)]="sort"><option value="period">{{ 'use.s.period' | t }}</option><option value="today">{{ 'use.s.today' | t }}</option><option value="online">{{ 'use.s.online' | t }}</option></select>
      </div>
      <div class="card bg-base-100 shadow"><div class="overflow-x-auto"><table class="table table-sm">
        <thead><tr><th>{{ 'use.col.client' | t }}</th><th class="text-right">{{ 'use.col.today' | t }}</th><th class="text-right">{{ 'use.col.week' | t }}</th><th class="text-right">{{ 'use.col.period' | t }}</th>
          <th>{{ 'use.col.plan' | t }}</th><th>{{ 'use.col.devices' | t }}</th><th>{{ 'use.col.online' | t }}</th><th>{{ 'use.col.node' | t }}</th><th></th></tr></thead>
        <tbody>@for (r of rows(); track r.sub_id) {
          <tr class="hover cursor-pointer" (click)="open(r)">
            <td><div class="font-medium">{{ r.client }}</div><div class="text-xs opacity-60">{{ r.country }} {{ r.label }}</div></td>
            <td class="text-right font-mono">{{ bytes(r.today) }}</td><td class="text-right font-mono">{{ bytes(r.week) }}</td><td class="text-right font-mono font-semibold">{{ bytes(r.period) }}</td>
            <td class="text-xs">{{ r.plan }}@if (r.limit_bytes) { <div class="opacity-60">{{ bytes(r.used_bytes) }} / {{ bytes(r.limit_bytes) }}</div> }</td>
            <td>{{ r.devices ?? '—' }}@if (r.devices_limit) { / {{ r.devices_limit }} }</td>
            <td class="text-xs whitespace-nowrap">@if (r.online_at) { <span [class.text-success]="recent(r.online_at)">●</span> {{ ago(r.online_at) }} } @else { — }</td>
            <td class="text-xs">{{ r.last_node || '—' }}</td>
            <td class="whitespace-nowrap">@for (f of r.flags; track f) { <span class="badge badge-sm me-1" [class]="flagCls(f)" [title]="'use.f.' + f | t">{{ flagIcon(f) }}</span> }</td>
          </tr>
        } @empty { <tr><td colspan="9" class="text-center opacity-60 py-6">{{ 'use.none' | t }}</td></tr> }</tbody>
      </table></div></div>
    }

    @if (sel(); as r) {
      <dialog class="modal modal-open"><div class="modal-box max-w-2xl">
        <h3 class="font-bold text-lg">{{ r.client }}</h3>
        <div class="text-sm opacity-70 mb-3">{{ r.plan }} · {{ 'use.col.period' | t }}: {{ bytes(r.period) }} · {{ 'use.col.devices' | t }}: {{ r.devices ?? '—' }}@if (r.devices_limit) { /{{ r.devices_limit }} }</div>
        @if (cu(); as c) {
          <div class="flex items-end gap-[2px] h-32 mb-2">
            @for (p of c.series; track p.day) { <div class="flex-1 flex flex-col justify-end h-full" [title]="p.day + ': ' + bytes(p.bytes)"><div class="bg-primary rounded-t" [style.height.%]="pct(p.bytes, c.series)" [style.min-height.px]="p.bytes ? 2 : 0"></div></div> }
          </div>
        }
        <div class="grid grid-cols-2 gap-2 text-sm">
          <div class="opacity-60">{{ 'use.col.online' | t }}</div><div>{{ r.online_at ? when(r.online_at) : '—' }}</div>
          <div class="opacity-60">{{ 'use.col.node' | t }}</div><div>{{ r.last_node || '—' }}</div>
          <div class="opacity-60">{{ 'use.app' | t }}</div><div class="break-all text-xs">{{ r.app || '—' }}</div>
          <div class="opacity-60">{{ 'use.expires' | t }}</div><div>{{ r.expires_at?.slice(0, 10) }}</div>
        </div>
        @if (r.flags.length) { <div class="mt-3 space-y-1">@for (f of r.flags; track f) { <div class="text-sm">{{ flagIcon(f) }} {{ 'use.h.' + f | t }}</div> }</div> }
        <div class="modal-action">
          @if (r.client_id) { <a class="btn btn-sm" [routerLink]="['/clients', r.client_id]" (click)="sel.set(null)">{{ 'use.openClient' | t }} →</a> }
          <button class="btn btn-sm" (click)="sel.set(null)">{{ 'common.cancel' | t }}</button>
        </div>
      </div><div class="modal-backdrop" (click)="sel.set(null)"></div></dialog>
    }`,
})
export class Usage implements OnInit, OnDestroy {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canEdit = this.auth.can('usage', 'update');
  d = signal<any>(null); days = signal(30); flag = signal(''); sel = signal<any>(null); cu = signal<any>(null);
  q = ''; sort = 'period'; showCfg = false; cfg: any = {};
  flagKeys = ['abuse', 'traffic', 'devices', 'never', 'inactive'];
  private timer: any;
  flagIcon = (f: string) => FLAG[f]?.icon || '•';
  flagCls = (f: string) => FLAG[f]?.cls || 'badge-ghost';
  bytes(b: number) { const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0, v = b || 0; while (v >= 1024 && i < 4) { v /= 1024; i++; } return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${u[i]}`; }
  pct = (v: number, s: any[]) => (v / Math.max(1, ...s.map((x) => x.bytes))) * 100;
  when = (v: string) => new Date(v).toLocaleString(this.i18n.lang(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  recent = (v: string) => Date.now() - new Date(v).getTime() < 10 * 60e3;
  ago(v: string) { const m = Math.round((Date.now() - new Date(v).getTime()) / 60e3); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; }
  kpis = computed(() => {
    const k = this.d()?.kpis; if (!k) return [];
    return [
      { key: 'active', value: k.active, cls: '', flag: '' }, { key: 'online', value: `${k.online_now} / ${k.online_24h}`, cls: 'text-success', flag: '' },
      { key: 'today', value: this.bytes(k.today), cls: '', flag: '' }, { key: 'week', value: this.bytes(k.week), cls: '', flag: '' },
      { key: 'abuse', value: k.abuse, cls: k.abuse ? 'text-error' : '', flag: 'abuse' }, { key: 'limits', value: k.traffic + k.devices, cls: k.traffic + k.devices ? 'text-warning' : '', flag: 'devices' },
      { key: 'never', value: k.never, cls: k.never ? 'text-info' : '', flag: 'never' }, { key: 'inactive', value: k.inactive, cls: '', flag: 'inactive' },
    ];
  });
  rows = computed(() => {
    const x = this.d(); if (!x) return [];
    const q = this.q.trim().toLowerCase(), f = this.flag();
    let l = x.rows.filter((r: any) => (!f || r.flags.includes(f) || (f === 'devices' && r.flags.includes('traffic'))) && (!q || `${r.client} ${r.country} ${r.label} ${r.plan}`.toLowerCase().includes(q)));
    if (this.sort === 'today') l = [...l].sort((a: any, b: any) => b.today - a.today);
    if (this.sort === 'online') l = [...l].sort((a: any, b: any) => String(b.online_at || '').localeCompare(String(a.online_at || '')));
    return l.slice(0, 500);
  });

  async ngOnInit() { await this.load(); this.timer = setInterval(() => { if (!document.hidden && !this.sel()) this.load(true); }, 120e3); }
  ngOnDestroy() { clearInterval(this.timer); }
  async load(quiet = false) {
    const r: any = quiet ? await this.api.get('/api/usage', { days: String(this.days()) }).catch(() => null) : await this.act.run(() => this.api.get('/api/usage', { days: String(this.days()) }));
    if (r) { this.d.set(r); this.cfg = { ...r.settings }; }
  }
  async refresh() { if (await this.act.run(() => this.api.post('/api/usage/refresh', {}), 'use.refreshed')) await this.load(); }
  async saveCfg() {
    const c = this.cfg, b = { enabled: !!c.enabled, alerts: !!c.alerts, abuse_gb_day: +c.abuse_gb_day, near_limit_pct: +c.near_limit_pct, inactive_days: +c.inactive_days, interval_min: +c.interval_min };
    if (await this.act.run(() => this.api.put('/api/usage/settings', b), 'common.saved')) { this.showCfg = false; await this.load(); }
  }
  async open(r: any) {
    this.sel.set(r); this.cu.set(null);
    if (r.client_id) { const x: any = await this.api.get(`/api/usage/clients/${r.client_id}`, { days: String(this.days()) }).catch(() => null); if (x) this.cu.set(x); }
  }
}
