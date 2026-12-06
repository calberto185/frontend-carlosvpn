import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const SPAN: Record<number, string> = { 1: 'md:col-span-1', 2: 'md:col-span-2', 3: 'md:col-span-2 xl:col-span-3', 4: 'md:col-span-2 xl:col-span-4' };
const TONE: Record<string, string> = { good: 'text-success', warn: 'text-warning', bad: 'text-error' };

// Panel → Resumen: bloques que calcula el servidor según el rol. El admin decide qué bloques ve cada rol y su orden.
@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">{{ 'dash.title' | t }}</h1>
      @if (at()) { <span class="text-xs opacity-60">{{ 'dash.updated' | t }} {{ time(at()) }}</span> }
      <button class="btn btn-sm btn-ghost" (click)="load()" [title]="'dash.refresh' | t">🔄</button>
      @if (canConfig()) { <button class="btn btn-sm" (click)="openConfig()">🧩 {{ 'dash.customize' | t }}</button> }
    </div>

    <div class="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
      @for (w of widgets(); track w.id) {
        <div class="card bg-base-100 shadow" [class]="span(w.size)"><div class="card-body p-4 gap-3">
          <div class="flex items-center gap-2">
            <h2 class="font-semibold grow">{{ 'dash.w.' + w.id | t }}</h2>
            @if (w.badge) { <span class="badge badge-error badge-sm">{{ w.badge }}</span> }
            @if (w.link) { <a class="btn btn-xs btn-ghost" [routerLink]="w.link">{{ 'dash.seeAll' | t }} →</a> }
          </div>

          @switch (w.kind) {
            @case ('kpis') {
              @if (w.missing?.length) { <div class="text-xs text-warning">⚠️ {{ 'dash.missingRates' | t }} {{ w.missing.join(', ') }}</div> }
              <div class="grid gap-3" [class]="w.size >= 4 ? 'grid-cols-2 lg:grid-cols-4' : 'grid-cols-2'">
                @for (k of w.items; track k.label) {
                  <div class="rounded-box bg-base-200 p-3">
                    <div class="text-xs opacity-70">{{ k.label | t }}</div>
                    <div class="text-2xl font-semibold" [class]="tone(k.tone)">{{ k.money !== undefined ? money(k.money, w.currency) : k.value }}</div>
                    <div class="text-xs flex gap-2">
                      @if (k.delta !== undefined && k.delta !== null) { <span [class]="deltaCls(k)">{{ k.delta > 0 ? '▲' : k.delta < 0 ? '▼' : '•' }} {{ abs(k.delta) }}% <span class="opacity-60">{{ 'dash.vsLast' | t }}</span></span> }
                      @if (k.sub) { <span class="opacity-60">{{ k.sub }}</span> }
                    </div>
                  </div>
                }
              </div>
            }
            @case ('bars') {
              <div class="flex gap-3 text-xs">@for (s of w.series; track s.label) { <span class="flex items-center gap-1"><span class="inline-block w-3 h-3 rounded" [style.background]="s.color"></span>{{ s.label | t }}@if (w.currency) { ({{ w.currency }}) }</span> }</div>
              <div class="flex items-end gap-[2px] h-40">
                @for (l of w.labels; track $index; let i = $index) {
                  <div class="flex-1 flex flex-col h-full justify-end items-center min-w-0" [title]="barTitle(w, i)">
                    <div class="w-full flex items-end gap-px grow">
                      @for (s of w.series; track s.label) { <div class="flex-1 rounded-t" [style.background]="s.color" [style.height.%]="barPct(w, s.values[i])" [style.min-height.px]="s.values[i] ? 2 : 0"></div> }
                    </div>
                    @if (showTick(w, i)) { <div class="text-[10px] opacity-60 mt-1">{{ l }}</div> } @else { <div class="text-[10px] mt-1">&nbsp;</div> }
                  </div>
                }
              </div>
              <div class="text-xs opacity-60">{{ 'dash.total' | t }}: @for (s of w.series; track s.label; let last = $last) { {{ w.currency ? money(sum(s.values), w.currency) : sum(s.values) }}@if (!last) { · } }</div>
            }
            @case ('donut') {
              @if (total(w.items)) {
                <div class="flex items-center gap-4">
                  <svg viewBox="0 0 42 42" class="w-28 h-28 shrink-0 -rotate-90">
                    <circle cx="21" cy="21" r="15.9" fill="none" class="stroke-base-200" stroke-width="6"></circle>
                    @for (s of arcs(w.items); track $index) { <circle cx="21" cy="21" r="15.9" fill="none" [attr.stroke]="s.color" stroke-width="6" [attr.stroke-dasharray]="s.dash" [attr.stroke-dashoffset]="s.offset"><title>{{ lbl(s) }}: {{ s.value }}</title></circle> }
                  </svg>
                  <ul class="text-sm space-y-1 min-w-0">
                    @for (s of w.items; track $index) { <li class="flex items-center gap-2"><span class="inline-block w-3 h-3 rounded shrink-0" [style.background]="s.color"></span><span class="truncate">{{ lbl(s) }}</span><span class="ms-auto font-mono ps-2">{{ s.value }}</span></li> }
                  </ul>
                </div>
              } @else { <div class="text-sm opacity-60">{{ 'dash.empty' | t }}</div> }
            }
            @case ('hbars') {
              @for (x of w.items; track $index) {
                <div class="text-sm"><div class="flex gap-2"><span class="grow truncate">{{ lbl(x) }}</span><span class="font-mono">{{ x.value }}</span></div>
                  <progress class="progress progress-primary h-1.5" [value]="x.value" [max]="max(w.items)"></progress></div>
              } @empty { <div class="text-sm opacity-60">{{ 'dash.empty' | t }}</div> }
            }
            @case ('status') {
              <div class="flex gap-3">
                <div class="rounded-box bg-base-200 p-3 grow"><div class="text-xs opacity-70">{{ 'dash.k.ok' | t }}</div><div class="text-2xl font-semibold text-success">{{ w.ok }}</div></div>
                <div class="rounded-box bg-base-200 p-3 grow"><div class="text-xs opacity-70">{{ 'dash.k.fail' | t }}</div><div class="text-2xl font-semibold" [class.text-error]="w.fail">{{ w.fail }}</div></div>
              </div>
              @for (x of w.items; track $index) { <a class="text-sm hover:underline" [routerLink]="x.link"><span class="text-error">●</span> <b>{{ x.text }}</b> <span class="opacity-70">{{ x.sub }}</span></a> }
              @if (!w.fail) { <div class="text-sm text-success">✅ {{ 'dash.allOk' | t }}</div> }
            }
            @case ('list') {
              <ul class="divide-y divide-base-200">
                @for (x of w.items; track $index) {
                  <li class="py-1.5 flex items-start gap-2 text-sm">
                    @if (x.link) { <a class="grow min-w-0 hover:underline" [routerLink]="x.link"><div class="truncate font-medium">{{ lbl(x) }}</div><div class="truncate text-xs opacity-60">{{ x.sub }}</div></a> }
                    @else { <div class="grow min-w-0"><div class="truncate font-medium">{{ lbl(x) }}</div><div class="truncate text-xs opacity-60">{{ x.sub }}</div></div> }
                    @if (x.right) { <span class="text-xs font-mono whitespace-nowrap" [class]="tone(x.tone)">{{ x.time ? time(x.right) : x.right }}</span> }
                  </li>
                } @empty { <li class="text-sm opacity-60 py-2">{{ 'dash.empty' | t }}</li> }
              </ul>
            }
          }
        </div></div>
      } @empty {
        @if (loaded()) { <div class="opacity-60 col-span-full">{{ 'dash.none' | t }}</div> }
      }
    </div>

    @if (cfg(); as c) {
      <dialog class="modal modal-open"><div class="modal-box max-w-2xl">
        <h3 class="font-bold text-lg mb-1">🧩 {{ 'dash.customize' | t }}</h3>
        <p class="text-sm opacity-70 mb-3">{{ 'dash.cfgHelp' | t }}</p>
        <label class="form-control mb-3"><span class="label-text">{{ 'dash.forRole' | t }}</span>
          <select class="select select-bordered select-sm" [ngModel]="role()" (ngModelChange)="pickRole($event)">
            @for (r of c.roles; track r.name) { <option [value]="r.name">{{ r.label }}@if (!r.configured) { ({{ 'dash.default' | t }}) }</option> }
          </select></label>
        <ul class="space-y-1 max-h-[55vh] overflow-y-auto pe-1">
          @for (id of order(); track id; let i = $index; let first = $first; let last = $last) {
            <li class="flex items-center gap-2 rounded-box border border-base-200 px-2 py-1" [class.opacity-50]="!allowed(id)">
              <input type="checkbox" class="checkbox checkbox-sm" [checked]="on().has(id)" (change)="toggle(id)" />
              <span class="grow text-sm">{{ 'dash.w.' + id | t }}
                @if (!allowed(id)) { <span class="badge badge-ghost badge-xs ms-1" [title]="'dash.noPermHelp' | t">{{ 'dash.noPerm' | t }}</span> }</span>
              <button class="btn btn-xs btn-ghost" [disabled]="first" (click)="move(i, -1)">▲</button>
              <button class="btn btn-xs btn-ghost" [disabled]="last" (click)="move(i, 1)">▼</button>
            </li>
          }
        </ul>
        <div class="modal-action">
          <button class="btn btn-sm btn-ghost me-auto" (click)="reset()">{{ 'dash.reset' | t }}</button>
          <button class="btn btn-sm" (click)="cfg.set(null)">{{ 'common.cancel' | t }}</button>
          <button class="btn btn-sm btn-primary" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </div><div class="modal-backdrop" (click)="cfg.set(null)"></div></dialog>
    }`,
})
export class Dashboard implements OnInit, OnDestroy {
  private api = inject(Api); private act = inject(Act); private i18n = inject(I18n);
  widgets = signal<any[]>([]); at = signal(''); canConfig = signal(false); loaded = signal(false);
  private timer: any;
  // configuración
  cfg = signal<any>(null); role = signal(''); order = signal<string[]>([]); on = signal<Set<string>>(new Set());
  private roleData = computed(() => this.cfg()?.roles.find((r: any) => r.name === this.role()));

  async ngOnInit() {
    await this.load();
    this.timer = setInterval(() => { if (!document.hidden && !this.cfg()) this.load(true); }, 60e3);
  }
  ngOnDestroy() { clearInterval(this.timer); }
  async load(quiet = false) {
    const r: any = quiet ? await this.api.get('/api/dashboard').catch(() => null) : await this.act.run(() => this.api.get('/api/dashboard'));
    if (r) { this.widgets.set(r.widgets); this.at.set(r.at); this.canConfig.set(!!r.can_config); }
    this.loaded.set(true);
  }

  // ---- formato y gráficos ----
  span = (n: number) => SPAN[n] || SPAN[1];
  tone = (t: string) => TONE[t] || '';
  abs = Math.abs;
  deltaCls = (k: any) => { const good = k.invert ? k.delta <= 0 : k.delta >= 0; return good ? 'text-success' : 'text-error'; };
  money(v: number, cur = 'USD') { try { return new Intl.NumberFormat(this.i18n.lang(), { style: 'currency', currency: cur, currencyDisplay: 'code', maximumFractionDigits: 2 }).format(v || 0); } catch { return `${(v || 0).toFixed(2)} ${cur}`; } }
  time(v: string) { const d = new Date(v); return isNaN(+d) ? v : d.toLocaleString(this.i18n.lang(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  lbl = (x: any) => { if (x.text !== undefined) return x.text; const t = this.i18n.t(x.label as any); return t === x.label ? (x.raw || x.label.split('.').pop()) : t; };
  sum = (v: number[]) => Math.round(v.reduce((a, b) => a + (b || 0), 0) * 100) / 100;
  max = (l: any[]) => Math.max(1, ...l.map((x) => x.value));
  total = (l: any[]) => l.reduce((a, x) => a + x.value, 0);
  barPct(w: any, v: number) { const m = Math.max(1, ...w.series.flatMap((s: any) => s.values)); return ((v || 0) / m) * 100; }
  showTick = (w: any, i: number) => w.labels.length <= 12 || i % 5 === 0 || i === w.labels.length - 1;
  barTitle(w: any, i: number) { return w.labels[i] + ' · ' + w.series.map((s: any) => `${this.lbl(s)}: ${w.currency ? this.money(s.values[i], w.currency) : s.values[i]}`).join(' · '); }
  arcs(items: any[]) {
    const t = this.total(items), C = 100; let acc = 0;
    return items.map((x) => { const len = (x.value / t) * C, o = { ...x, dash: `${len} ${C - len}`, offset: String(-acc) }; acc += len; return o; });
  }

  // ---- configuración por rol (solo admin) ----
  async openConfig() { const r: any = await this.act.run(() => this.api.get('/api/dashboard/config')); if (r) { this.cfg.set(r); this.pickRole(r.roles.find((x: any) => x.name !== 'admin')?.name || r.roles[0].name); } }
  pickRole(name: string) {
    this.role.set(name); const r = this.roleData(), all = this.cfg().catalog.map((w: any) => w.id);
    this.order.set([...r.widgets, ...all.filter((id: string) => !r.widgets.includes(id))]);
    this.on.set(new Set(r.widgets));
  }
  allowed = (id: string) => !!this.roleData()?.allowed.includes(id);
  toggle(id: string) { const s = new Set(this.on()); s.has(id) ? s.delete(id) : s.add(id); this.on.set(s); }
  move(i: number, d: number) { const o = [...this.order()]; [o[i], o[i + d]] = [o[i + d], o[i]]; this.order.set(o); }
  private async put(widgets: string[] | null) {
    const r: any = await this.act.run(() => this.api.put(`/api/dashboard/config/${this.role()}`, { widgets }), 'common.saved');
    if (r) { this.cfg.set(r); this.pickRole(this.role()); await this.load(true); }
  }
  save() { return this.put(this.order().filter((id) => this.on().has(id))); }
  reset() { return this.put(null); }
}
