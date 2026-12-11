import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-servers',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex items-center gap-2 mb-1"><h1 class="text-2xl grow">{{ 'panels.title' | t }}</h1>
      @if (auth.can('settings/servers', 'update')) { <button class="btn btn-sm btn-ghost" [title]="'pl.syncHelp' | t" (click)="syncLabels()">🏷 {{ 'pl.sync' | t }}</button> }
      @if (canManage()) { <button class="btn btn-primary btn-sm" (click)="open()">+ {{ 'srv.new' | t }}</button> }</div>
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
              <td class="text-end">@if (canManage()) { <button class="btn btn-sm btn-ghost" (click)="open(p)">{{ 'common.edit' | t }}</button> } @if (auth.can('remnawave', 'view') && p.has_token && p.provider === 'remnawave') { <button class="btn btn-sm" (click)="check(p.id)">{{ 'panels.check' | t }}</button> <button class="btn btn-sm btn-ghost" (click)="nodes(p.id)">{{ 'panels.nodes' | t }}</button> <button class="btn btn-sm btn-ghost" (click)="openAuto(p.id)">{{ 'auto.btn' | t }}</button> }</td>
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

    }

    @if (auto(); as a) {
      <div class="modal modal-open" (click)="auto.set(null)"><div class="modal-box max-w-2xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg">{{ 'auto.title' | t }} — {{ cur() }}</h3>
        <p class="text-sm opacity-70 mt-1 mb-3">{{ 'auto.intro' | t }}</p>
        <div class="flex flex-wrap gap-2 mb-3 text-sm">
          <span class="badge" [class]="a.template.up_to_date ? 'badge-success' : 'badge-warning'">{{ 'auto.template' | t }}: {{ (a.template.up_to_date ? 'auto.ok' : (a.template.exists ? 'auto.outdated' : 'auto.missing')) | t }}</span>
          <span class="badge" [class]="a.auto.ok ? 'badge-success' : 'badge-warning'">{{ 'auto.host' | t }}: {{ (a.auto.ok ? 'auto.ok' : (a.auto.exists ? 'auto.outdated' : 'auto.missing')) | t }}@if (a.auto.exists && !a.auto.first) { · {{ 'auto.notFirst' | t }} }</span>
          <span class="badge" [class]="a.pool_count ? 'badge-success' : 'badge-warning'">{{ 'auto.pool' | t }}: {{ a.pool_count }}</span>
        </div>
        <div class="overflow-x-auto max-h-80"><table class="table table-sm">
          <thead><tr><th>{{ 'auto.inPool' | t }}</th><th>Host</th><th></th></tr></thead>
          <tbody>
            @for (h of a.hosts; track h.uuid) {
              <tr [class.opacity-50]="h.disabled">
                <td><input type="checkbox" class="toggle toggle-sm toggle-success" [checked]="h.pool" [disabled]="!canAuto() || busy()" (change)="setPool(h.uuid, !h.pool)" /></td>
                <td><div class="font-medium">{{ h.remark }}</div><div class="text-xs opacity-60 mono">{{ h.address }}:{{ h.port }}</div></td>
                <td class="text-xs">@for (tg of h.tags; track tg) { <span class="badge badge-ghost badge-sm me-1">{{ tg }}</span> }@if (h.disabled) { <span class="badge badge-sm">off</span> }</td>
              </tr>
            }
          </tbody>
        </table></div>
        @if (!a.pool_count) { <p class="text-xs text-warning mt-2">{{ 'auto.noPool' | t }}</p> }
        <div class="modal-action">
          <button class="btn" (click)="auto.set(null)">{{ 'common.close' | t }}</button>
          @if (canAuto()) { <button class="btn btn-primary" [disabled]="!a.pool_count || busy()" (click)="applyAuto()">{{ 'auto.apply' | t }}</button> }
        </div>
      </div></div>
    }

    @if (modal()) {
      <div class="modal modal-open" (click)="modal.set(false)"><div class="modal-box max-w-2xl" (click)="$event.stopPropagation()">
        <h3 class="font-bold text-lg mb-3">{{ editing() ? ('srv.edit' | t) + ': ' + f.id : ('srv.new' | t) }}</h3>
        <div class="grid gap-3 sm:grid-cols-2">
          <label class="form-control"><span class="label-text">{{ 'panels.provider' | t }}</span>
            <select class="select select-bordered" name="provider" [(ngModel)]="f.provider" [disabled]="editing()">
              @for (x of providers(); track x.id) { <option [value]="x.id" [disabled]="!x.available">{{ x.id }}{{ x.available ? '' : ' (' + ('srv.soon' | t) + ')' }}</option> }
            </select></label>
          <label class="form-control"><span class="label-text">{{ 'plans.id' | t }}</span><input class="input input-bordered" name="id" maxlength="32" placeholder="rw2" [(ngModel)]="f.id" [disabled]="editing()" /></label>
          <label class="form-control"><span class="label-text">{{ 'common.name' | t }}</span><input class="input input-bordered" name="name" maxlength="80" [(ngModel)]="f.name" /></label>
          <label class="form-control"><span class="label-text">{{ 'srv.subUrl' | t }}</span><input class="input input-bordered mono" name="sub_url" placeholder="https://sub.ejemplo.com" [(ngModel)]="f.sub_url" /></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'panels.apiUrl' | t }}</span><input class="input input-bordered mono" name="api_url" placeholder="https://panel.ejemplo.com" [(ngModel)]="f.api_url" /></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'panels.token' | t }}</span>
            <input class="input input-bordered mono" name="api_token" type="password" autocomplete="new-password" [placeholder]="editing() ? ('srv.tokenKeep' | t) : ''" [(ngModel)]="f.api_token" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'srv.tokenHint' | t }}</span></label>
          <label class="form-control sm:col-span-2"><span class="label-text">{{ 'srv.caddy' | t }}</span>
            <input class="input input-bordered mono" name="caddy_key" type="password" autocomplete="new-password" [(ngModel)]="f.caddy_key" />
            @if (editing()) { <label class="label cursor-pointer justify-start gap-2"><input type="checkbox" class="checkbox checkbox-xs" name="clear_caddy" [(ngModel)]="f.clear_caddy" /><span class="label-text-alt">{{ 'srv.clearCaddy' | t }}</span></label> }</label>

          <div class="sm:col-span-2 flex flex-wrap items-center gap-2">
            <button class="btn btn-sm" type="button" [disabled]="!canTest()" (click)="test()">{{ 'srv.test' | t }}</button>
            @if (probe(); as r) { <span class="badge" [class]="r.ok ? 'badge-success' : 'badge-error'">{{ r.ok ? ('srv.tested' | t) : ('srv.testFail' | t) }}</span>
              @for (c of entries(r.checks); track c[0]) { @if (!c[1].ok) { <span class="text-error text-xs">{{ c[0] }}: {{ c[1].error }}</span> } } }
          </div>

          <div class="sm:col-span-2 border-t border-base-300 pt-3">
            <div class="font-medium">{{ 'srv.squads' | t }}</div>
            @if (probe()?.squads?.length) {
              <div class="grid gap-1 mt-2 sm:grid-cols-2">@for (q of probe().squads; track q.uuid) {
                <label class="label cursor-pointer justify-start gap-2 border border-base-300 rounded-lg px-3 py-2">
                  <input type="checkbox" class="checkbox checkbox-sm" [checked]="f.squads.includes(q.uuid)" (change)="toggle(q.uuid)" />
                  <span class="grow"><span class="font-medium">{{ q.name || q.uuid.slice(0, 8) }}</span><br /><span class="text-xs opacity-60">{{ q.inbounds }} {{ 'srv.inbounds' | t }} · {{ q.members }} {{ 'srv.members' | t }}</span></span>
                </label> }</div>
            } @else { <p class="text-xs opacity-70 mt-1">{{ 'srv.squadsHint' | t }}</p> }
            @if (!f.squads.length) { <p class="text-xs text-warning mt-2">{{ 'srv.noSquads' | t }}</p> }
            <p class="text-xs opacity-70 mt-2">{{ 'sq.help' | t }}</p>
            @if (editing() && f.squads.length) { <button type="button" class="btn btn-xs btn-outline mt-1" (click)="syncSquads()">🔄 {{ 'sq.syncAll' | t }}</button> }
          </div>
          @if (!editing()) { <label class="label cursor-pointer justify-start gap-2 sm:col-span-2"><input type="checkbox" class="checkbox checkbox-sm" name="skip" [(ngModel)]="f.skip_check" /><span class="label-text">{{ 'srv.skip' | t }}</span></label> }
        </div>
        <div class="modal-action">
          @if (editing()) { <button class="btn btn-ghost text-error me-auto" (click)="remove()">{{ 'common.delete' | t }}</button> }
          <button class="btn" (click)="modal.set(false)">{{ 'common.close' | t }}</button>
          <button class="btn btn-primary" [disabled]="!canSave()" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </div></div>
    }`,
})
export class Servers implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  // Pone nombre, contacto, plan y tipo en la descripción y la etiqueta de cada usuario en Remnawave.
  async syncLabels() {
    const r = await this.act.run(() => this.api.post('/api/panel-labels/sync', { force: true }));
    if (r) alert(this.i18n.t('pl.syncDone').replace('{u}', String(r.updated)).replace('{f}', String(r.failed)));
  }
  auto = signal<any>(null); busy = signal(false);
  canAuto = () => this.auth.can('remnawave', 'update');
  list = signal<any[]>([]); result = signal<any>(null); nodeList = signal<any[]>([]); cur = signal('');
  providers = signal<{ id: string; available: boolean }[]>([]); modal = signal(false); editing = signal(false); probe = signal<any>(null);
  f: any = this.blank();
  private blank() { return { provider: 'remnawave', id: '', name: '', sub_url: '', api_url: '', api_token: '', caddy_key: '', clear_caddy: false, skip_check: false, squads: [] as string[] }; }
  // Los secretos mueven control sobre los paneles VPN: solo el administrador los gestiona (el servidor también lo exige).
  canManage = () => this.auth.isAdmin();
  canTest = () => !!(this.f.api_url && (this.f.api_token || this.editing()));
  canSave = () => !!(this.f.id.trim() && this.f.sub_url && this.f.api_url && (this.editing() || this.f.api_token));
  toggle(u: string) { this.f.squads = this.f.squads.includes(u) ? this.f.squads.filter((x: string) => x !== u) : [...this.f.squads, u]; }

  open(p?: any) {
    this.probe.set(null); this.editing.set(!!p);
    this.f = p ? { ...this.blank(), provider: p.provider, id: p.id, name: p.name, sub_url: p.sub_url, api_url: p.api_url || '', squads: [...(p.squad_uuids || [])] } : this.blank();
    this.modal.set(true);
    if (p && p.has_token) this.test(true); // carga la lista de squads con el token ya guardado
  }
  private creds() { const f = this.f; return { ...(this.editing() ? { panel_id: f.id } : {}), api_url: f.api_url, ...(f.api_token ? { api_token: f.api_token } : {}), ...(f.caddy_key ? { caddy_key: f.caddy_key } : {}) }; }
  async test(quiet = false) {
    const r = quiet ? await this.api.post('/api/panels/test', this.creds()).catch(() => null) : await this.act.run(() => this.api.post('/api/panels/test', this.creds()));
    if (r) this.probe.set(r);
  }
  async save() {
    const f = this.f;
    const common = { name: f.name || f.id, sub_url: f.sub_url, api_url: f.api_url, squad_uuids: f.squads, ...(f.api_token ? { api_token: f.api_token } : {}), ...(f.caddy_key ? { caddy_key: f.caddy_key } : {}) };
    const r = await this.act.run(() => (this.editing()
      ? this.api.patch(`/api/panels/${encodeURIComponent(f.id)}`, { ...common, ...(f.clear_caddy ? { clear_caddy: true } : {}) })
      : this.api.post('/api/panels', { ...common, provider: f.provider, id: f.id.trim(), skip_check: !!f.skip_check })), 'common.saved');
    if (r) {
      const ss = (r as any).squad_sync;
      if (ss) alert(ss.error ? this.i18n.t('sq.err').replace('{e}', ss.error) : this.sqText(ss));
      this.f.api_token = ''; this.f.caddy_key = ''; this.modal.set(false); this.load();
    }
  }
  // Squads del servidor → también a los clientes que ya tienen cuenta en él.
  private sqText = (o: any) => this.i18n.t('sq.done').replace('{u}', String(o.updated)).replace('{n}', String(o.unchanged)).replace('{f}', String(o.failed)) + (o.errors?.length ? `\n${o.errors.join('\n')}` : '');
  async syncSquads() {
    if (!confirm(this.i18n.t('sq.ask'))) return;
    const r: any = await this.act.run(() => this.api.post(`/api/panels/${encodeURIComponent(this.f.id)}/sync-squads`, {}));
    if (r) alert(this.sqText(r));
  }
  async remove() {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.delete(`/api/panels/${encodeURIComponent(this.f.id)}`), 'common.saved');
    if (r) { this.modal.set(false); this.load(); }
  }
  entries = (o: Record<string, any>) => Object.entries(o || {});
  num = (v: unknown) => (typeof v === 'number' ? v : null);
  ngOnInit() { this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/panels')); if (r) { this.list.set(r.panels); this.providers.set(r.providers || []); } }
  async check(id: string) { this.cur.set(id); const r = await this.act.run(() => this.api.get('/api/remna/check', { panel: id })); if (r) { this.result.set(r); this.load(); } }
  async nodes(id: string) { this.cur.set(id); const r = await this.act.run(() => this.api.get('/api/remna/nodes', { panel: id })); if (r) this.nodeList.set(r.nodes); }
  // ⚡ Auto: hosts del panel con su marca de pool; aplicar crea/actualiza la plantilla y el host Auto.
  async openAuto(id: string) { this.cur.set(id); const r = await this.act.run(() => this.api.get('/api/remna/auto', { panel: id })); if (r) this.auto.set(r); }
  async setPool(host: string, on: boolean) {
    this.busy.set(true);
    const r = await this.act.run(() => this.api.post(`/api/remna/auto/pool?panel=${encodeURIComponent(this.cur())}`, { host, on }));
    this.busy.set(false);
    if (r) this.auto.set(r); else this.openAuto(this.cur());
  }
  async applyAuto() {
    this.busy.set(true);
    const r = await this.act.run(() => this.api.post(`/api/remna/auto/apply?panel=${encodeURIComponent(this.cur())}`), 'auto.applied');
    this.busy.set(false);
    if (r) this.auto.set(r);
  }
  async nodeAct(uuid: string, a: string) {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    const r = await this.act.run(() => this.api.post(`/api/remna/nodes/${encodeURIComponent(uuid)}/${a}?panel=${encodeURIComponent(this.cur())}`), 'common.saved');
    if (r) this.nodes(this.cur());
  }
}
