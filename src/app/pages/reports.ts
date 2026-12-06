import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

interface Col { key: string; type: string; label: string; default: boolean; values: string[] | null; ops: string[] }
interface Src { key: string; icon: string; label: string; columns: Col[]; presets: { id: string; label: string; filters: any[] }[]; sort: any }
const NOVALUE = new Set(['empty', 'nempty', 'true', 'false', 'today', 'this_month', 'last_month', 'this_year']);
const LIMITS = [10, 50, 100, 500, 1000, 5000, 'all'];

// Panel → Reportes: elige una sección del sistema, sus columnas y filtros, ve la vista previa con totales y
// descarga el Excel (o CSV). Los reportes se pueden guardar para repetirlos.
@Component({
  selector: 'app-reports',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4"><h1 class="text-2xl grow">📊 {{ 'rep.title' | t }}</h1></div>
    <div class="grid gap-4 xl:grid-cols-4">
      <div class="space-y-4">
        <div class="card bg-base-100 shadow"><div class="card-body p-3 gap-1">
          <div class="font-semibold text-sm px-1">{{ 'rep.sources' | t }}</div>
          @for (s of sources(); track s.key) {
            <button class="text-left px-2 py-1.5 rounded-box hover:bg-base-200 text-sm" [class.bg-base-200]="src()?.key === s.key" [class.font-semibold]="src()?.key === s.key" (click)="pick(s)">{{ s.icon }} {{ s.label }}</button>
          }
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body p-3 gap-1">
          <div class="font-semibold text-sm px-1">{{ 'rep.saved' | t }}</div>
          @for (r of saved(); track r.id) {
            <div class="flex items-center gap-1"><button class="text-left px-2 py-1 rounded-box hover:bg-base-200 text-sm grow truncate" (click)="loadSaved(r)">{{ icon(r.source) }} {{ r.name }}@if (r.shared) { <span class="opacity-50"> · 👥</span> }</button>
              @if (canDelete) { <button class="btn btn-ghost btn-xs" (click)="delSaved(r)">✕</button> }</div>
          } @empty { <div class="text-xs opacity-60 px-1">{{ 'rep.noSaved' | t }}</div> }
        </div></div>
      </div>

      @if (src(); as s) {
        <div class="xl:col-span-3 space-y-4">
          <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
            <div class="flex flex-wrap items-center gap-2">
              <div class="text-lg font-semibold grow">{{ s.icon }} {{ s.label }}</div>
              <input class="input input-bordered input-sm w-64" maxlength="80" [(ngModel)]="title" [placeholder]="'rep.titlePh' | t" />
            </div>
            @if (s.presets.length) {
              <div class="flex flex-wrap items-center gap-1"><span class="text-xs opacity-70 me-1">⚡ {{ 'rep.presets' | t }}</span>
                @for (p of s.presets; track p.id) { <button class="btn btn-xs btn-outline" (click)="applyPreset(p)">{{ p.label }}</button> }</div>
            }

            <div class="font-semibold text-sm">{{ 'rep.columns' | t }} <span class="opacity-50 font-normal">({{ cols.length }})</span>
              <button class="btn btn-ghost btn-xs" (click)="setCols('all')">{{ 'rep.all' | t }}</button><button class="btn btn-ghost btn-xs" (click)="setCols('none')">{{ 'rep.none' | t }}</button><button class="btn btn-ghost btn-xs" (click)="setCols('default')">{{ 'rep.default' | t }}</button></div>
            <div class="flex flex-wrap gap-1">
              @for (c of s.columns; track c.key) { <button class="btn btn-xs" [class.btn-primary]="cols.includes(c.key)" (click)="toggleCol(c.key)">{{ c.label }}</button> }
            </div>
            @if (cols.length > 1) {
              <div class="flex flex-wrap gap-1 items-center text-xs"><span class="opacity-70">{{ 'rep.order' | t }}:</span>
                @for (k of cols; track k; let i = $index) { <span class="badge badge-ghost gap-1">@if (i > 0) { <a class="cursor-pointer" (click)="moveCol(i, -1)">◀</a> }{{ colLabel(k) }}@if (i < cols.length - 1) { <a class="cursor-pointer" (click)="moveCol(i, 1)">▶</a> }</span> }</div>
            }

            <div class="flex flex-wrap items-center gap-2 mt-1">
              <span class="font-semibold text-sm">{{ 'rep.filters' | t }}</span>
              @if (filters.length > 1) { <select class="select select-bordered select-xs" [(ngModel)]="match"><option value="all">{{ 'rep.matchAll' | t }}</option><option value="any">{{ 'rep.matchAny' | t }}</option></select> }
              <button class="btn btn-xs" (click)="addFilter()">+ {{ 'rep.addFilter' | t }}</button>
              <span class="grow"></span>
              <input class="input input-bordered input-xs w-56" [(ngModel)]="search" [placeholder]="'rep.search' | t" />
            </div>
            @for (f of filters; track $index; let i = $index) {
              <div class="flex flex-wrap items-center gap-2 bg-base-200 rounded-box p-2">
                <select class="select select-bordered select-sm" [ngModel]="f.col" (ngModelChange)="setFilterCol(f, $event)">@for (c of s.columns; track c.key) { <option [value]="c.key">{{ c.label }}</option> }</select>
                <select class="select select-bordered select-sm" [(ngModel)]="f.op">@for (o of col(f.col)?.ops || []; track o) { <option [value]="o">{{ 'rep.op.' + o | t }}</option> }</select>
                @if (!noValue(f.op)) {
                  @switch (inputKind(f)) {
                    @case ('multi') {
                      <div class="flex flex-wrap gap-1 max-w-xl">
                        @for (v of vals()[f.col] || []; track v.value) { <button class="btn btn-xs" [class.btn-primary]="(f.value || []).includes(v.value)" (click)="toggleVal(f, v.value)">{{ valLabel(v.value) }} <span class="opacity-60">{{ v.count }}</span></button> }
                        @if (!(vals()[f.col] || []).length) { <span class="text-xs opacity-60">{{ 'rep.noValues' | t }}</span> }
                      </div>
                    }
                    @case ('number') { <input type="number" class="input input-bordered input-sm w-28" [(ngModel)]="f.value" />@if (f.op === 'between') { <span class="text-xs">{{ 'rep.and' | t }}</span><input type="number" class="input input-bordered input-sm w-28" [(ngModel)]="f.value2" /> } }
                    @case ('days') { <input type="number" min="1" class="input input-bordered input-sm w-24" [(ngModel)]="f.value" /><span class="text-xs">{{ 'rep.days' | t }}</span> }
                    @case ('date') { <input type="date" class="input input-bordered input-sm" [(ngModel)]="f.value" />@if (f.op === 'between') { <span class="text-xs">{{ 'rep.and' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="f.value2" /> } }
                    @default { <input class="input input-bordered input-sm w-56" [(ngModel)]="f.value" [attr.list]="'dl-' + i" [placeholder]="f.op === 'in' ? ('rep.commaList' | t) : ''" />
                      <datalist [id]="'dl-' + i">@for (v of vals()[f.col] || []; track v.value) { <option [value]="v.value"></option> }</datalist> }
                  }
                }
                <span class="grow"></span><button class="btn btn-ghost btn-xs" (click)="filters.splice(i, 1)">✕</button>
              </div>
            }

            <div class="flex flex-wrap items-end gap-3 mt-1">
              <label class="form-control"><span class="label-text text-xs">{{ 'rep.sortBy' | t }}</span>
                <div class="join"><select class="select select-bordered select-sm join-item" [(ngModel)]="sort.col"><option value="">—</option>@for (c of s.columns; track c.key) { <option [value]="c.key">{{ c.label }}</option> }</select>
                  <select class="select select-bordered select-sm join-item" [(ngModel)]="sort.dir"><option value="desc">↓ {{ 'rep.desc' | t }}</option><option value="asc">↑ {{ 'rep.asc' | t }}</option></select></div></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'rep.thenBy' | t }}</span>
                <div class="join"><select class="select select-bordered select-sm join-item" [(ngModel)]="sort2.col"><option value="">—</option>@for (c of s.columns; track c.key) { <option [value]="c.key">{{ c.label }}</option> }</select>
                  <select class="select select-bordered select-sm join-item" [(ngModel)]="sort2.dir"><option value="desc">↓</option><option value="asc">↑</option></select></div></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'rep.limit' | t }}</span>
                <select class="select select-bordered select-sm" [(ngModel)]="limit">@for (l of limits; track l) { <option [ngValue]="l">{{ l === 'all' ? ('rep.allRows' | t) : l }}</option> }</select></label>
              <label class="form-control"><span class="label-text text-xs">{{ 'rep.groupBy' | t }}</span>
                <select class="select select-bordered select-sm" [(ngModel)]="group"><option value="">—</option>@for (c of groupable(); track c.key) { <option [value]="c.key">{{ c.label }}</option> }</select></label>
            </div>

            <div class="flex flex-wrap items-center gap-2 mt-2">
              <button class="btn btn-primary btn-sm" [disabled]="!cols.length || busy()" (click)="preview()">🔎 {{ 'rep.preview' | t }}</button>
              <button class="btn btn-success btn-sm" [disabled]="!cols.length || busy()" (click)="download('xlsx')">⬇️ Excel</button>
              <button class="btn btn-sm" [disabled]="!cols.length || busy()" (click)="download('csv')">CSV</button>
              <span class="grow"></span>
              @if (canCreate) {
                <input class="input input-bordered input-sm w-48" maxlength="80" [(ngModel)]="saveName" [placeholder]="'rep.saveAs' | t" />
                <label class="label cursor-pointer gap-1"><input type="checkbox" class="checkbox checkbox-xs" [(ngModel)]="shared" /><span class="label-text text-xs">{{ 'rep.shared' | t }}</span></label>
                <button class="btn btn-sm" [disabled]="!saveName.trim()" (click)="save()">💾 {{ 'common.save' | t }}</button>
              }
            </div>
          </div></div>

          @if (res(); as r) {
            <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
              <div class="text-sm"><b>{{ r.matched }}</b> {{ 'rep.matched' | t }} · {{ r.scanned }} {{ 'rep.scanned' | t }} · {{ 'rep.inFile' | t }}: <b>{{ r.in_file }}</b>@if (r.in_file > r.preview) { · {{ 'rep.previewOnly' | t }} {{ r.preview }} }</div>
              @if (totalKeys(r).length) {
                <div class="flex flex-wrap gap-2">@for (k of totalKeys(r); track k) { <div class="badge badge-lg badge-outline gap-1">{{ colLabel(k) }}: Σ {{ num(r.totals[k].sum) }} · x̄ {{ num(r.totals[k].avg) }}</div> }</div>
              }
              @if (r.groups) {
                <div class="overflow-x-auto"><table class="table table-xs w-auto">
                  <thead><tr><th>{{ colLabel(r.query.group) }}</th><th>{{ 'rep.count' | t }}</th>@for (k of totalKeys(r); track k) { <th>Σ {{ colLabel(k) }}</th> }</tr></thead>
                  <tbody>@for (g of r.groups; track g.value) { <tr><td>{{ g.value ? valLabel(g.value) : ('rep.emptyVal' | t) }}</td><td>{{ g.count }}</td>@for (k of totalKeys(r); track k) { <td>{{ num(g.sums[k]) }}</td> }</tr> }</tbody>
                </table></div>
              }
              <div class="overflow-auto max-h-[60vh] border border-base-200 rounded-box"><table class="table table-xs table-pin-rows">
                <thead><tr>@for (k of r.query.columns; track k) { <th class="whitespace-nowrap">{{ colLabel(k) }}</th> }</tr></thead>
                <tbody>@for (row of r.rows; track $index) { <tr>@for (k of r.query.columns; track k) { <td class="whitespace-nowrap max-w-xs truncate" [title]="cell(row[k], k)">{{ cell(row[k], k) }}</td> }</tr> }
                  @empty { <tr><td [attr.colspan]="r.query.columns.length" class="opacity-60">{{ 'rep.noRows' | t }}</td></tr> }</tbody>
              </table></div>
            </div></div>
          }
        </div>
      } @else {
        <div class="xl:col-span-3 card bg-base-100 shadow"><div class="card-body text-sm opacity-70">{{ 'rep.pickSource' | t }}</div></div>
      }
    </div>
  `,
})
export class Reports implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('reports', 'create'); canDelete = this.auth.can('reports', 'delete');
  sources = signal<Src[]>([]); saved = signal<any[]>([]); src = signal<Src | null>(null);
  vals = signal<Record<string, { value: string; count: number }[]>>({}); res = signal<any>(null); busy = signal(false);
  limits = LIMITS;
  cols: string[] = []; filters: any[] = []; match = 'all'; search = ''; sort: any = { col: '', dir: 'desc' }; sort2: any = { col: '', dir: 'asc' };
  limit: any = 100; group = ''; title = ''; saveName = ''; shared = false;

  col = (k: string) => this.src()?.columns.find((c) => c.key === k);
  colLabel = (k: string) => this.col(k)?.label || k;
  icon = (k: string) => this.sources().find((s) => s.key === k)?.icon || '📄';
  noValue = (op: string) => NOVALUE.has(op);
  groupable = () => (this.src()?.columns || []).filter((c) => ['enum', 'boolean', 'string', 'array', 'date'].includes(c.type));
  valLabel = (v: any) => { const k = `rep.v.${v}`; const t = this.i18n.t(k); return t === k ? String(v) : t; };
  num = (n: any) => (n == null ? '—' : new Intl.NumberFormat(this.i18n.lang(), { maximumFractionDigits: 2 }).format(n));
  totalKeys = (r: any) => Object.keys(r.totals || {});
  inputKind(f: any) {
    const c = this.col(f.col); if (!c) return 'text';
    if (c.type === 'enum' || c.type === 'array') return 'multi';
    if (c.type === 'number') return 'number';
    if (c.type === 'date') return ['last_days', 'next_days'].includes(f.op) ? 'days' : 'date';
    return 'text';
  }
  cell(v: any, k: string) {
    const c = this.col(k);
    if (v === null || v === undefined || v === '') return '';
    if (Array.isArray(v)) return v.join(', ');
    if (c?.type === 'boolean') return v ? '✓' : '—';
    if (c?.type === 'date') { try { return new Intl.DateTimeFormat(this.i18n.lang(), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v)); } catch { return String(v); } }
    if (c?.type === 'number') return this.num(v);
    if (c?.type === 'enum') return this.valLabel(v);
    return String(v);
  }

  async ngOnInit() {
    const r: any = await this.act.run(() => this.api.get('/api/reports/sources')); if (r) this.sources.set(r.sources);
    await this.refreshSaved();
  }
  async refreshSaved() { try { const r: any = await this.api.get('/api/reports/saved'); this.saved.set(r.reports); } catch { /* sin permiso */ } }
  pick(s: Src, keep = false) {
    this.src.set(s); this.res.set(null); this.vals.set({});
    if (!keep) { this.cols = s.columns.filter((c) => c.default).map((c) => c.key); this.filters = []; this.match = 'all'; this.search = ''; this.sort = { col: s.sort?.col || '', dir: s.sort?.dir || 'desc' }; this.sort2 = { col: '', dir: 'asc' }; this.limit = 100; this.group = ''; this.title = ''; this.saveName = ''; this.shared = false; }
  }
  setCols(m: 'all' | 'none' | 'default') { const s = this.src()!; this.cols = m === 'all' ? s.columns.map((c) => c.key) : m === 'none' ? [] : s.columns.filter((c) => c.default).map((c) => c.key); }
  toggleCol(k: string) { const i = this.cols.indexOf(k); if (i >= 0) this.cols.splice(i, 1); else this.cols.push(k); }
  moveCol(i: number, d: number) { const a = this.cols; [a[i], a[i + d]] = [a[i + d], a[i]]; }
  addFilter() { const c = this.src()!.columns[0]; const f = { col: c.key, op: c.ops[0], value: null, value2: null }; this.filters.push(f); this.loadValues(c.key); }
  setFilterCol(f: any, k: string) { const c = this.col(k)!; f.col = k; f.op = c.ops[0]; f.value = null; f.value2 = null; this.loadValues(k); }
  toggleVal(f: any, v: string) { const a: string[] = Array.isArray(f.value) ? f.value : []; f.value = a.includes(v) ? a.filter((x) => x !== v) : [...a, v]; }
  async loadValues(k: string) {
    const c = this.col(k); if (!c || !['enum', 'array', 'string'].includes(c.type) || this.vals()[k]) return;
    try { const r: any = await this.api.post('/api/reports/values', { source: this.src()!.key, column: k }); this.vals.set({ ...this.vals(), [k]: r.values }); } catch { /* sin sugerencias */ }
  }
  applyPreset(p: any) { this.filters = structuredClone(p.filters); this.match = 'all'; for (const f of this.filters) { this.loadValues(f.col); for (const k of [f.col]) if (!this.cols.includes(k)) this.cols.push(k); } this.preview(); }
  private body(extra: any = {}) {
    return { source: this.src()!.key, columns: this.cols, filters: this.filters.map((f) => ({ col: f.col, op: f.op, value: f.value, value2: f.value2 })), match: this.match, search: this.search,
      sort: this.sort.col ? this.sort : null, sort2: this.sort2.col ? this.sort2 : null, limit: this.limit, group: this.group || null, title: this.title, ...extra };
  }
  async preview() { this.busy.set(true); const r = await this.act.run(() => this.api.post('/api/reports/run', this.body())); this.busy.set(false); if (r) this.res.set(r); }
  async download(format: 'xlsx' | 'csv') {
    this.busy.set(true);
    try {
      const res = await fetch('/api/reports/export', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'carlosvpn' }, body: JSON.stringify(this.body({ format })) });
      if (!res.ok) { let m = ''; try { m = (await res.json()).error; } catch { /* */ } throw new Error(m || String(res.status)); }
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') || '')?.[1] || `reporte.${format}`;
      const a = document.createElement('a'); a.href = URL.createObjectURL(await res.blob()); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e: any) { this.act.run(async () => { throw e; }); }
    this.busy.set(false);
  }
  async save() {
    const r = await this.act.run(() => this.api.post('/api/reports/saved', this.body({ name: this.saveName.trim(), shared: this.shared })), 'common.saved');
    if (r) await this.refreshSaved();
  }
  async delSaved(r: any) { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.delete(`/api/reports/saved/${r.id}`), 'common.saved')) await this.refreshSaved(); }
  // Abre un reporte guardado con su configuración y muestra la vista previa.
  loadSaved(r: any) {
    const s = this.sources().find((x) => x.key === r.source); if (!s) return;
    this.pick(s, true);
    this.cols = [...r.columns]; this.filters = structuredClone(r.filters || []); this.match = r.match || 'all'; this.search = r.search || '';
    this.sort = r.sort ? { ...r.sort } : { col: '', dir: 'desc' }; this.sort2 = r.sort2 ? { ...r.sort2 } : { col: '', dir: 'asc' };
    this.limit = r.limit === 'all' ? 'all' : (LIMITS.includes(r.limit) ? r.limit : 100); this.group = r.group || ''; this.title = r.name; this.saveName = r.name; this.shared = !!r.shared;
    for (const f of this.filters) this.loadValues(f.col);
    this.preview();
  }
}
