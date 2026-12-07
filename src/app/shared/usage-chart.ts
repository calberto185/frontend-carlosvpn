import { Component, OnChanges, computed, inject, input, signal } from '@angular/core';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { I18n, TPipe } from '../i18n/i18n';

const GB = 1024 ** 3;
type Point = { day: string; bytes: number };

// Consumo de un cliente (ficha del cliente → Resumen): total del período, hoy, media y día pico, barras por día
// y estado de cada suscripción. Datos del recolector de uso (cada pocos minutos, desde que se activó).
@Component({
  selector: 'app-usage-chart',
  imports: [TPipe],
  template: `
    <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="font-semibold grow">📊 {{ 'cu.title' | t }}</h2>
        <div class="join">@for (n of [7, 30, 90]; track n) { <button class="btn btn-xs join-item" [class.btn-primary]="days() === n" (click)="setDays(n)">{{ n }} {{ 'common.days' | t }}</button> }</div>
        @if (auth.can('usage', 'update')) { <button class="btn btn-xs btn-ghost" [disabled]="busy()" (click)="refresh()" [title]="'cu.refresh' | t">🔄</button> }
      </div>

      @if (data(); as x) {
        <div class="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div class="bg-base-200 rounded-box p-3"><div class="text-xs opacity-60">{{ 'cu.period' | t }}</div><div class="text-lg font-bold">{{ bytes(x.total) }}</div></div>
          <div class="bg-base-200 rounded-box p-3"><div class="text-xs opacity-60">{{ 'cu.today' | t }}</div><div class="text-lg font-bold">{{ bytes(today()) }}</div></div>
          <div class="bg-base-200 rounded-box p-3"><div class="text-xs opacity-60">{{ 'cu.avg' | t }}</div><div class="text-lg font-bold">{{ bytes(avg()) }}</div></div>
          <div class="bg-base-200 rounded-box p-3"><div class="text-xs opacity-60">{{ 'cu.peak' | t }}</div><div class="text-lg font-bold">{{ bytes(peak().bytes) }}</div>
            @if (peak().bytes) { <div class="text-xs opacity-60">{{ i18n.day(peak().day + 'T12:00:00') }}</div> }</div>
        </div>

        @if (x.total > 0) {
          <div class="flex gap-2">
            <div class="flex flex-col justify-between text-[10px] opacity-60 text-end w-12 h-40 py-0.5"><span>{{ bytes(max()) }}</span><span>{{ bytes(max() / 2) }}</span><span>0</span></div>
            <div class="grow">
              <div class="flex items-end gap-[2px] h-40 border-b border-s border-base-300">
                @for (p of x.series; track p.day) {
                  <div class="flex-1 h-full flex flex-col justify-end group relative" [title]="i18n.day(p.day + 'T12:00:00') + ': ' + bytes(p.bytes)">
                    <div class="bg-primary rounded-t group-hover:bg-accent transition-colors" [style.height.%]="(p.bytes / max()) * 100" [style.min-height.px]="p.bytes ? 2 : 0"></div>
                  </div>
                }
              </div>
              <div class="flex gap-[2px] mt-1">
                @for (p of x.series; track p.day; let i = $index) { <div class="flex-1 text-[10px] opacity-60 text-center overflow-hidden">{{ label(i) ? p.day.slice(8) : '' }}</div> }
              </div>
            </div>
          </div>
        } @else {
          <div class="text-sm opacity-60 text-center py-6">{{ 'cu.empty' | t }}</div>
        }

        @if (subStates().length) {
          <div class="overflow-x-auto"><table class="table table-sm">
            <thead><tr><th>{{ 'cu.sub' | t }}</th><th>{{ 'cu.used' | t }}</th><th>{{ 'cu.devices' | t }}</th><th>{{ 'cu.lastOnline' | t }}</th><th>{{ 'cu.node' | t }}</th></tr></thead>
            <tbody>
              @for (st of subStates(); track st.id) {
                <tr>
                  <td>{{ st.name }}</td>
                  <td>{{ bytes(st.used_bytes) }} / {{ st.limit_bytes ? bytes(st.limit_bytes) : '∞' }}
                    @if (st.limit_bytes) { <progress class="progress w-24 block" [class.progress-warning]="st.used_bytes / st.limit_bytes > 0.8" [value]="st.used_bytes" [max]="st.limit_bytes"></progress> }</td>
                  <td>{{ st.devices ?? '—' }}</td>
                  <td>{{ st.online_at ? i18n.date(st.online_at) : ('cu.never' | t) }}</td>
                  <td class="text-xs">{{ st.last_node || '—' }}</td>
                </tr>
              }
            </tbody>
          </table></div>
        }
        <p class="text-xs opacity-50">{{ 'cu.note' | t }}</p>
      } @else if (error()) { <div class="text-sm text-error">{{ 'common.error' | t }}</div> }
      @else { <div class="skeleton h-40 w-full"></div> }
    </div></div>`,
})
export class UsageChart implements OnChanges {
  private api = inject(Api);
  auth = inject(Auth); i18n = inject(I18n);
  clientId = input.required<string>();
  subs = input<any[]>([]);
  days = signal(30); data = signal<{ series: Point[]; total: number; states: any[] } | null>(null); busy = signal(false); error = signal(false);

  max = computed(() => Math.max(1, ...(this.data()?.series || []).map((p) => p.bytes)));
  today = computed(() => { const s = this.data()?.series || []; return s.length ? s[s.length - 1].bytes : 0; });
  avg = computed(() => { const s = this.data()?.series || []; const used = s.filter((p) => p.bytes > 0); return used.length ? (this.data()!.total / used.length) : 0; });
  peak = computed(() => (this.data()?.series || []).reduce((a, p) => (p.bytes > a.bytes ? p : a), { day: '', bytes: 0 } as Point));
  subStates = computed(() => {
    const names = new Map((this.subs() || []).map((s: any) => [s.id, s.label || s.plan_name || s.id.slice(0, 8)]));
    return (this.data()?.states || []).map((s: any) => ({ ...s, name: names.get(s.id) || String(s.id).slice(0, 8) }));
  });
  label = (i: number) => { const n = this.data()?.series.length || 0; const step = n <= 10 ? 1 : n <= 31 ? 5 : 15; return i % step === 0 || i === n - 1; };
  bytes = (n: number) => { const v = Number(n || 0); return v >= GB ? `${(v / GB).toFixed(v >= 10 * GB ? 0 : 2)} GB` : v >= 1024 ** 2 ? `${Math.round(v / 1024 ** 2)} MB` : v > 0 ? `${Math.max(1, Math.round(v / 1024))} KB` : '0'; };

  ngOnChanges() { this.load(); }
  setDays(n: number) { this.days.set(n); this.load(); }
  async load() {
    try { this.data.set(await this.api.get(`/api/usage/clients/${encodeURIComponent(this.clientId())}`, { days: String(this.days()) })); this.error.set(false); }
    catch { this.error.set(true); }
  }
  async refresh() {
    this.busy.set(true);
    try { await this.api.post('/api/usage/refresh'); await this.load(); } catch { /* el error se ve al recargar */ } finally { this.busy.set(false); }
  }
}
