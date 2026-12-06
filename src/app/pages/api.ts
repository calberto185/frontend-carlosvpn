import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

type Tab = 'routes' | 'stats' | 'tokens';
const METHOD: Record<string, string> = { GET: 'badge-info', POST: 'badge-success', PUT: 'badge-warning', PATCH: 'badge-warning', DELETE: 'badge-error' };
const AUTHB: Record<string, string> = { admin: 'badge-primary', service: 'badge-secondary', client: 'badge-accent', public: 'badge-ghost', signature: 'badge-neutral', subscription: 'badge-neutral' };

// Forma aprendida → texto legible tipo TypeScript.
function tree(s: any, ind = ''): string {
  if (!s) return '—';
  if (s.anyOf) return s.anyOf.map((x: any) => tree(x, ind)).join(' | ');
  const n = s.nullable ? ' | null' : '';
  if (s.type === 'object') {
    const props = Object.entries(s.properties || {});
    if (!props.length) return '{}' + n;
    const req = new Set(s.required || []);
    return '{\n' + props.map(([k, v]) => `${ind}  ${k}${req.has(k) ? '' : '?'}: ${tree(v, ind + '  ')}`).join(',\n') + `\n${ind}}` + n;
  }
  if (s.type === 'array') return (s.items ? `${tree(s.items, ind)}[]` : 'any[]') + n;
  return (s.format ? `${s.type} (${s.format})` : s.type || 'any') + n;
}

// Panel → API: todas las rutas del backend (se actualizan solas), su uso, los cuerpos que se envían y reciben,
// un probador estilo Postman, el OpenAPI para importar en Postman/Swagger y los tokens de API para integraciones.
@Component({
  selector: 'app-api',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">🧩 {{ 'api.title' | t }}</h1>
      <button class="btn btn-sm" (click)="download()">⬇️ {{ 'api.openapi' | t }}</button>
      <button class="btn btn-sm btn-ghost" (click)="load()">↻</button>
    </div>
    <div role="tablist" class="tabs tabs-bordered mb-4">
      @for (x of tabs; track x.k) { <a role="tab" class="tab" [class.tab-active]="tab() === x.k" (click)="tab.set(x.k); x.k === 'tokens' && loadTokens()">{{ x.l | t }}</a> }
    </div>

    @if (d(); as d) {
      @switch (tab()) {
        @case ('routes') {
          <div class="flex flex-wrap gap-2 mb-3">
            <input class="input input-bordered input-sm grow min-w-48" [(ngModel)]="q" [placeholder]="'api.search' | t" />
            <select class="select select-bordered select-sm" [(ngModel)]="fTag"><option value="">{{ 'api.allGroups' | t }}</option>@for (g of tags(); track g.k) { <option [value]="g.k">{{ g.l }}</option> }</select>
            <select class="select select-bordered select-sm" [(ngModel)]="fAuth"><option value="">{{ 'api.allAuth' | t }}</option>@for (a of auths; track a) { <option [value]="a">{{ 'api.auth.' + a | t }}</option> }</select>
            <select class="select select-bordered select-sm" [(ngModel)]="fMethod"><option value="">{{ 'api.allMethods' | t }}</option>@for (m of methods; track m) { <option [value]="m">{{ m }}</option> }</select>
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="fUsed" /><span class="label-text">{{ 'api.onlyUsed' | t }}</span></label>
          </div>
          <div class="text-xs opacity-60 mb-2">{{ filtered().length }} / {{ d.routes.length }} {{ 'api.routes' | t }}</div>
          @for (g of grouped(); track g.k) {
            <div class="card bg-base-100 shadow mb-3"><div class="card-body p-3">
              <div class="font-semibold mb-1">{{ g.l }} <span class="opacity-50 text-xs">({{ g.rows.length }})</span></div>
              @for (r of g.rows; track r.key) {
                <button class="flex items-center gap-2 py-1 px-1 rounded hover:bg-base-200 text-left w-full" (click)="open(r)">
                  <span class="badge badge-sm w-16 justify-center font-mono" [class]="methodB(r.method)">{{ r.method }}</span>
                  <span class="font-mono text-xs grow truncate">{{ r.path }}</span>
                  @if (r.permission) { <span class="text-xs opacity-60 hidden md:inline">{{ r.permission.key }}·{{ r.permission.action || '—' }}</span> }
                  <span class="badge badge-xs" [class]="authB(r.auth)">{{ 'api.auth.' + r.auth | t }}</span>
                  <span class="text-xs w-20 text-right tabular-nums" [class.opacity-40]="!r.stats.count">{{ r.stats.count }} · {{ r.stats.avg_ms }}ms</span>
                  @if (r.stats.e5) { <span class="badge badge-error badge-xs">{{ r.stats.e5 }}</span> }
                </button>
              }
            </div></div>
          }
        }
        @case ('stats') {
          <div class="stats shadow bg-base-100 w-full mb-4">
            <div class="stat"><div class="stat-title">{{ 'api.routes' | t }}</div><div class="stat-value text-2xl">{{ d.totals.routes }}</div></div>
            <div class="stat"><div class="stat-title">{{ 'api.calls' | t }}</div><div class="stat-value text-2xl">{{ d.totals.calls }}</div></div>
            <div class="stat"><div class="stat-title">{{ 'api.today' | t }}</div><div class="stat-value text-2xl">{{ today() }}</div></div>
            <div class="stat"><div class="stat-title">{{ 'api.errors5' | t }}</div><div class="stat-value text-2xl" [class.text-error]="d.totals.errors">{{ d.totals.errors }}</div></div>
          </div>
          <div class="card bg-base-100 shadow mb-4"><div class="card-body p-4">
            <div class="font-semibold mb-2">{{ 'api.perDay' | t }}</div>
            <div class="flex items-end gap-1 h-40">
              @for (b of days(); track b.d) { <div class="flex-1 flex flex-col items-center justify-end h-full" [title]="b.d + ': ' + b.n">
                <div class="w-full bg-primary rounded-t" [style.height.%]="b.pct"></div><div class="text-[10px] opacity-60 mt-1">{{ b.d.slice(8) }}</div></div> }
            </div>
          </div></div>
          <div class="grid gap-4 lg:grid-cols-2">
            @for (box of boxes(); track box.k) {
              <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-1">
                <div class="font-semibold mb-1">{{ box.k | t }}</div>
                @for (x of box.rows; track x.r.key) {
                  <button class="text-left" (click)="tab.set('routes'); open(x.r)">
                    <div class="flex items-center gap-2 text-xs"><span class="badge badge-xs font-mono" [class]="methodB(x.r.method)">{{ x.r.method }}</span><span class="font-mono truncate grow">{{ x.r.path }}</span><span class="tabular-nums">{{ x.label }}</span></div>
                    <div class="h-1.5 bg-base-200 rounded mt-0.5"><div class="h-1.5 rounded" [class]="box.color" [style.width.%]="x.pct"></div></div>
                  </button>
                } @empty { <div class="text-sm opacity-60">{{ 'api.noData' | t }}</div> }
              </div></div>
            }
          </div>
        }
        @case ('tokens') {
          <div class="grid gap-4 lg:grid-cols-3">
            <div class="lg:col-span-2 card bg-base-100 shadow"><div class="card-body p-4">
              <div class="overflow-x-auto"><table class="table table-sm">
                <thead><tr><th>{{ 'api.t.name' | t }}</th><th>{{ 'api.t.role' | t }}</th><th>{{ 'api.t.state' | t }}</th><th>{{ 'api.t.last' | t }}</th><th>{{ 'api.t.uses' | t }}</th><th></th></tr></thead>
                <tbody>@for (x of tokens(); track x.id) {
                  <tr><td><div class="font-medium">{{ x.name }}</div><div class="font-mono text-xs opacity-60">{{ x.prefix }}…</div></td><td>{{ x.role }}</td>
                    <td><span class="badge badge-sm" [class]="x.state === 'active' ? 'badge-success' : 'badge-ghost'">{{ 'api.st.' + x.state | t }}</span>@if (x.expires_at) { <div class="text-xs opacity-60">{{ 'api.t.until' | t }} {{ date(x.expires_at) }}</div> }</td>
                    <td class="text-xs">{{ x.last_used_at ? date(x.last_used_at) : '—' }}<div class="opacity-60">{{ x.last_ip }}</div></td><td>{{ x.uses }}</td>
                    <td class="text-right whitespace-nowrap">@if (canEdit && x.state === 'active') { <button class="btn btn-xs" (click)="revoke(x)">{{ 'api.revoke' | t }}</button> }
                      @if (canDelete) { <button class="btn btn-xs btn-ghost text-error" (click)="removeToken(x)">✕</button> }</td></tr>
                } @empty { <tr><td colspan="6" class="opacity-60">{{ 'api.noTokens' | t }}</td></tr> }</tbody>
              </table></div>
            </div></div>
            <div class="space-y-4">
              @if (canCreate) {
                <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
                  <div class="font-semibold">{{ 'api.newToken' | t }}</div>
                  <input class="input input-bordered input-sm" maxlength="60" [(ngModel)]="nt.name" [placeholder]="'api.t.namePh' | t" />
                  <label class="form-control"><span class="label-text text-xs">{{ 'api.t.role' | t }}</span>
                    <select class="select select-bordered select-sm" [(ngModel)]="nt.role">@for (r of roles(); track r.name) { <option [value]="r.name">{{ r.label || r.name }}</option> }</select></label>
                  <div class="grid grid-cols-2 gap-2">
                    <label class="form-control"><span class="label-text text-xs">{{ 'api.t.days' | t }}</span><input type="number" min="1" class="input input-bordered input-sm" [(ngModel)]="nt.expires_days" placeholder="∞" /></label>
                    <label class="form-control"><span class="label-text text-xs">{{ 'api.t.rate' | t }}</span><input type="number" min="1" class="input input-bordered input-sm" [(ngModel)]="nt.rate_per_min" placeholder="120" /></label>
                  </div>
                  <label class="form-control"><span class="label-text text-xs">{{ 'api.t.ips' | t }}</span><input class="input input-bordered input-sm font-mono" [(ngModel)]="nt.ip_allow" placeholder="203.0.113.10, 10.0.0.0/8" /></label>
                  <button class="btn btn-primary btn-sm" [disabled]="!nt.name || !nt.role" (click)="createToken()">{{ 'api.create' | t }}</button>
                  @if (created(); as c) {
                    <div class="alert alert-warning flex-col items-start gap-1 text-xs">
                      <b>{{ 'api.copyNow' | t }}</b>
                      <code class="break-all select-all bg-base-100 p-2 rounded w-full">{{ c.token }}</code>
                      <button class="btn btn-xs" (click)="act.copy(c.token)">{{ 'common.copy' | t }}</button>
                    </div>
                  }
                </div></div>
              }
              <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2 text-xs">
                <div class="font-semibold text-sm">{{ 'api.howTitle' | t }}</div>
                <div class="opacity-80">{{ 'api.howText' | t }}</div>
                <pre class="bg-base-200 p-2 rounded overflow-x-auto">curl {{ d.base_url }}/api/clients \\
  -H "Authorization: Bearer {{ d.token_prefix }}…"</pre>
              </div></div>
            </div>
          </div>
        }
      }
    } @else { <div class="skeleton h-64 w-full"></div> }

    @if (sel(); as r) {
      <dialog class="modal modal-open"><div class="modal-box max-w-4xl">
        <div class="flex items-center gap-2 mb-2"><span class="badge font-mono" [class]="methodB(r.method)">{{ r.method }}</span><span class="font-mono text-sm break-all grow">{{ r.path }}</span>
          <button class="btn btn-sm btn-ghost" (click)="sel.set(null)">✕</button></div>
        <div class="flex flex-wrap gap-2 text-xs mb-3">
          <span class="badge" [class]="authB(r.auth)">{{ r.auth_label }}</span>
          @if (r.permission) { <span class="badge badge-outline">{{ 'api.perm' | t }}: {{ r.permission.key }} · {{ r.permission.action || ('api.sessionOnly' | t) }}</span> }
          <span class="badge badge-ghost">{{ r.tag_label }}</span>
        </div>
        <div class="stats stats-horizontal shadow-sm bg-base-200 mb-3 text-xs w-full">
          <div class="stat py-2"><div class="stat-title">{{ 'api.calls' | t }}</div><div class="stat-value text-lg">{{ r.stats.count }}</div></div>
          <div class="stat py-2"><div class="stat-title">{{ 'api.avg' | t }}</div><div class="stat-value text-lg">{{ r.stats.avg_ms }} ms</div></div>
          <div class="stat py-2"><div class="stat-title">4xx / 5xx</div><div class="stat-value text-lg">{{ r.stats.e4 }} / {{ r.stats.e5 }}</div></div>
          <div class="stat py-2"><div class="stat-title">{{ 'api.last' | t }}</div><div class="stat-value text-sm">{{ r.stats.last ? date(r.stats.last) : '—' }}</div></div>
        </div>
        @if (by(r).length) { <div class="text-xs opacity-70 mb-3">{{ 'api.who' | t }}: @for (b of by(r); track b.k) { <span class="me-2">{{ 'api.src.' + b.k | t }} {{ b.n }}</span> }</div> }
        <div class="grid gap-3 md:grid-cols-2">
          <div><div class="font-semibold text-sm mb-1">{{ 'api.reqBody' | t }}</div><pre class="bg-base-200 p-2 rounded text-xs overflow-auto max-h-64">{{ tree(r.schema.req) }}</pre>
            @if (r.schema.query) { <div class="font-semibold text-sm mt-2 mb-1">{{ 'api.query' | t }}</div><pre class="bg-base-200 p-2 rounded text-xs overflow-auto max-h-32">{{ tree(r.schema.query) }}</pre> }</div>
          <div><div class="font-semibold text-sm mb-1">{{ 'api.resBody' | t }}</div><pre class="bg-base-200 p-2 rounded text-xs overflow-auto max-h-80">{{ tree(r.schema.res) }}</pre></div>
        </div>
        @if (!r.stats.count) { <div class="text-xs opacity-60 mt-2">{{ 'api.learnHint' | t }}</div> }
        <div class="font-semibold text-sm mt-3 mb-1">cURL</div>
        <pre class="bg-base-200 p-2 rounded text-xs overflow-x-auto">{{ curl(r) }}</pre>

        @if (['admin', 'public'].includes(r.auth)) {
          <div class="divider my-2">{{ 'api.try' | t }}</div>
          <div class="grid gap-2 md:grid-cols-2">
            @for (p of r.params; track p) { <label class="form-control"><span class="label-text text-xs font-mono">:{{ p }}</span><input class="input input-bordered input-sm font-mono" [(ngModel)]="tp[p]" /></label> }
            <label class="form-control md:col-span-2"><span class="label-text text-xs">{{ 'api.queryStr' | t }}</span><input class="input input-bordered input-sm font-mono" [(ngModel)]="tq" placeholder="a=1&b=2" /></label>
            @if (r.method !== 'GET') { <label class="form-control md:col-span-2"><span class="label-text text-xs">JSON</span><textarea class="textarea textarea-bordered font-mono text-xs h-32" [(ngModel)]="tb"></textarea></label> }
            <label class="form-control md:col-span-2"><span class="label-text text-xs">{{ 'api.as' | t }}</span>
              <div class="join"><select class="select select-bordered select-sm join-item" [(ngModel)]="tmode"><option value="session">{{ 'api.mySession' | t }}</option><option value="token">{{ 'api.withToken' | t }}</option></select>
                @if (tmode === 'token') { <input class="input input-bordered input-sm join-item grow font-mono" type="password" [(ngModel)]="ttok" placeholder="cvpn_…" /> }</div></label>
          </div>
          <div class="flex items-center gap-2 mt-2">
            <button class="btn btn-primary btn-sm" [disabled]="trying()" (click)="send(r)">▶ {{ 'api.send' | t }}</button>
            @if (r.method !== 'GET') { <span class="text-xs text-warning">{{ 'api.realData' | t }}</span> }
          </div>
          @if (resp(); as x) {
            <div class="mt-2 text-xs"><span class="badge badge-sm" [class]="x.status < 400 ? 'badge-success' : 'badge-error'">{{ x.status }}</span> · {{ x.ms }} ms</div>
            <pre class="bg-base-200 p-2 rounded text-xs overflow-auto max-h-80 mt-1">{{ x.body }}</pre>
          }
        } @else { <div class="text-xs opacity-60 mt-3">{{ 'api.noTry' | t }}</div> }
      </div><div class="modal-backdrop" (click)="sel.set(null)"></div></dialog>
    }
  `,
})
export class ApiPage implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('apidocs', 'create'); canEdit = this.auth.can('apidocs', 'update'); canDelete = this.auth.can('apidocs', 'delete');
  tabs: { k: Tab; l: string }[] = [{ k: 'routes', l: 'api.tabRoutes' }, { k: 'stats', l: 'api.tabStats' }, { k: 'tokens', l: 'api.tabTokens' }];
  auths = ['admin', 'public', 'client', 'service', 'signature', 'subscription']; methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
  tab = signal<Tab>('routes'); d = signal<any>(null); sel = signal<any>(null);
  q = ''; fTag = ''; fAuth = ''; fMethod = ''; fUsed = false;
  tokens = signal<any[]>([]); roles = signal<any[]>([]); created = signal<any>(null);
  nt: any = { name: '', role: 'assistant', expires_days: '', rate_per_min: '', ip_allow: '' };
  tp: Record<string, string> = {}; tq = ''; tb = ''; tmode = 'session'; ttok = ''; trying = signal(false); resp = signal<any>(null);
  tree = tree;
  methodB = (m: string) => METHOD[m] || 'badge-ghost'; authB = (a: string) => AUTHB[a] || 'badge-ghost';
  date = (v: any) => { try { return new Intl.DateTimeFormat(this.i18n.lang(), { dateStyle: 'short', timeStyle: 'short' }).format(new Date(v)); } catch { return String(v); } };
  by = (r: any) => Object.entries(r.stats.by || {}).map(([k, n]) => ({ k, n })).sort((a: any, b: any) => b.n - a.n);
  tags = computed(() => { const m = new Map<string, string>(); for (const r of this.d()?.routes || []) m.set(r.tag, r.tag_label); return [...m].map(([k, l]) => ({ k, l })).sort((a, b) => a.l.localeCompare(b.l)); });
  filtered = () => { const q = this.q.trim().toLowerCase(); return (this.d()?.routes || []).filter((r: any) => (!q || r.path.toLowerCase().includes(q) || (r.permission?.key || '').includes(q)) && (!this.fTag || r.tag === this.fTag) && (!this.fAuth || r.auth === this.fAuth) && (!this.fMethod || r.method === this.fMethod) && (!this.fUsed || r.stats.count)); };
  grouped = () => { const m = new Map<string, any>(); for (const r of this.filtered()) { const g = m.get(r.tag) || { k: r.tag, l: r.tag_label, rows: [] }; g.rows.push(r); m.set(r.tag, g); } return [...m.values()].sort((a, b) => a.l.localeCompare(b.l)); };
  private todayKey = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
  today = computed(() => this.d()?.totals.days[this.todayKey()] || 0);
  days = computed(() => {
    const t = this.d()?.totals.days || {}, out = [];
    for (let i = 13; i >= 0; i--) { const d = new Date(Date.now() - 5 * 3600e3 - i * 86400e3).toISOString().slice(0, 10); out.push({ d, n: t[d] || 0 }); }
    const max = Math.max(1, ...out.map((x) => x.n)); return out.map((x) => ({ ...x, pct: Math.max(2, (x.n / max) * 100) }));
  });
  boxes = computed(() => {
    const rs = (this.d()?.routes || []).filter((r: any) => r.stats.count);
    const top = (arr: any[], val: (r: any) => number, label: (r: any) => string) => { const s = arr.map((r) => ({ r, v: val(r) })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 12); const max = Math.max(1, ...s.map((x) => x.v)); return s.map((x) => ({ r: x.r, pct: (x.v / max) * 100, label: label(x.r) })); };
    return [
      { k: 'api.mostUsed', color: 'bg-primary', rows: top(rs, (r) => r.stats.count, (r) => String(r.stats.count)) },
      { k: 'api.slowest', color: 'bg-warning', rows: top(rs, (r) => r.stats.avg_ms, (r) => `${r.stats.avg_ms} ms`) },
      { k: 'api.mostErrors', color: 'bg-error', rows: top(rs, (r) => r.stats.e5 * 1000 + r.stats.e4, (r) => `${r.stats.e4} / ${r.stats.e5}`) },
      { k: 'api.byToken', color: 'bg-success', rows: top(rs, (r) => r.stats.by?.token || 0, (r) => String(r.stats.by?.token || 0)) },
    ];
  });

  async ngOnInit() { await this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/apidocs')); if (r) this.d.set(r); }
  async loadTokens() { const r: any = await this.act.run(() => this.api.get('/api/apidocs/tokens')); if (r) { this.tokens.set(r.tokens); this.roles.set(r.roles); } }
  async createToken() {
    const r: any = await this.act.run(() => this.api.post('/api/apidocs/tokens', this.nt), 'common.saved');
    if (r) { this.created.set(r); this.nt = { name: '', role: this.nt.role, expires_days: '', rate_per_min: '', ip_allow: '' }; await this.loadTokens(); }
  }
  async revoke(x: any) { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.post(`/api/apidocs/tokens/${x.id}/revoke`), 'common.saved')) await this.loadTokens(); }
  async removeToken(x: any) { if (!confirm(this.i18n.t('common.confirm'))) return; if (await this.act.run(() => this.api.delete(`/api/apidocs/tokens/${x.id}`), 'common.saved')) await this.loadTokens(); }
  async download() {
    const r = await this.act.run(() => this.api.get('/api/apidocs/openapi.json')); if (!r) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 2)], { type: 'application/json' })); a.download = 'carlosvpn-openapi.json'; a.click(); URL.revokeObjectURL(a.href);
  }
  open(r: any) { this.sel.set(r); this.tp = {}; this.tq = ''; this.tb = r.example ? JSON.stringify(r.example, null, 2) : '{}'; this.resp.set(null); }
  private url(r: any) { let p = r.path; for (const k of r.params) p = p.replace(`:${k}`, encodeURIComponent(this.tp[k] || `:${k}`)); return p + (this.tq.trim() ? `?${this.tq.trim().replace(/^\?/, '')}` : ''); }
  curl(r: any) {
    const auth = r.auth === 'admin' ? ` \\\n  -H "Authorization: Bearer ${this.d()?.token_prefix || 'cvpn_'}…"` : r.auth === 'service' ? ' \\\n  -H "X-Service-Key: …"' : '';
    const body = r.method !== 'GET' && r.example ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(r.example)}'` : '';
    return `curl -X ${r.method} "${this.d()?.base_url || ''}${r.path.replace(/:([A-Za-z0-9_]+)/g, '{$1}')}"${auth}${body}`;
  }
  async send(r: any) {
    if (r.method !== 'GET' && !confirm(this.i18n.t('api.realDataAsk'))) return;
    let body: string | undefined;
    if (r.method !== 'GET') { try { body = JSON.stringify(JSON.parse(this.tb || '{}')); } catch { alert(this.i18n.t('api.badJson')); return; } }
    this.trying.set(true); const t0 = performance.now();
    try {
      const res = await fetch(this.url(r), { method: r.method, credentials: this.tmode === 'session' ? 'same-origin' : 'omit',
        headers: { 'X-Requested-With': 'carlosvpn', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(this.tmode === 'token' && this.ttok ? { Authorization: `Bearer ${this.ttok.trim()}` } : {}) }, body });
      const txt = await res.text(); let pretty = txt; try { pretty = JSON.stringify(JSON.parse(txt), null, 2); } catch { /* texto */ }
      this.resp.set({ status: res.status, ms: Math.round(performance.now() - t0), body: pretty.slice(0, 20000) });
    } catch (e: any) { this.resp.set({ status: 0, ms: Math.round(performance.now() - t0), body: String(e?.message || e) }); }
    this.trying.set(false);
  }
}
