import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const COLOR: Record<string, string> = { renewal: 'badge-warning', check: 'badge-info', task: 'badge-primary', other: 'badge-ghost' };

// Panel → Agenda: renovaciones, comprobaciones y tareas pendientes. Avisa a los admins N días antes de cada fecha.
@Component({
  selector: 'app-calendar',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-4">
      <h1 class="text-2xl grow">📅 {{ 'cal.title' | t }}</h1>
      <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="showDone" /><span class="label-text">{{ 'cal.showDone' | t }}</span></label>
      <select class="select select-bordered select-sm" [ngModel]="visFilter()" (ngModelChange)="visFilter.set($event)">
        <option value="">{{ 'cal.vis.all' | t }}</option><option value="mine">🔒 {{ 'cal.vis.mineOnly' | t }}</option><option value="team">👥 {{ 'cal.vis.teamOnly' | t }}</option>
      </select>
      @if (canCreate) { <button class="btn btn-primary btn-sm" (click)="open(null, '')">+ {{ 'cal.new' | t }}</button> }
    </div>
    <div class="grid gap-4 xl:grid-cols-3">
      <div class="card bg-base-100 shadow xl:col-span-2"><div class="card-body p-3 sm:p-4">
        <div class="flex items-center gap-2 mb-2">
          <button class="btn btn-sm btn-ghost" (click)="move(-1)">◀</button>
          <div class="grow text-center font-semibold">{{ monthLabel() }}</div>
          <button class="btn btn-sm btn-ghost" (click)="goToday()">{{ 'cal.today' | t }}</button>
          <button class="btn btn-sm btn-ghost" (click)="move(1)">▶</button>
        </div>
        <div class="grid grid-cols-7 text-xs text-center opacity-60 mb-1">@for (w of weekdays(); track $index) { <div>{{ w }}</div> }</div>
        <div class="grid grid-cols-7 gap-1">
          @for (c of cells(); track c.key) {
            <div class="min-h-20 rounded-box border p-1 text-xs" [class.border-primary]="c.date === today()" [class.border-base-200]="c.date !== today()" [class.opacity-40]="!c.inMonth"
              [class.cursor-pointer]="canCreate" (click)="canCreate && open(null, c.date)">
              <div class="text-right" [class.font-bold]="c.date === today()">{{ c.day }}</div>
              @for (e of c.events; track e.id) {
                <div class="badge badge-sm w-full justify-start truncate mt-0.5 h-auto py-0.5" [class]="color(e)" [class.line-through]="e.done" [title]="e.title" (click)="$event.stopPropagation(); open(e, '')">{{ visIcon(e) }} {{ e.title }}</div>
              }
            </div>
          }
        </div>
      </div></div>
      <div class="space-y-4">
        @if (overdue().length) {
          <div class="card bg-base-100 shadow border border-error"><div class="card-body p-4 gap-2">
            <div class="font-semibold text-error">⚠️ {{ 'cal.overdue' | t }}</div>
            @for (e of overdue(); track e.id) {
              <button class="text-left text-sm hover:underline" (click)="open(e, '')"><span class="font-mono opacity-70">{{ e.date }}</span> {{ visIcon(e) }} {{ e.title }}</button> }
          </div></div>
        }
        <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
          <div class="font-semibold">{{ 'cal.upcoming' | t }}</div>
          @for (e of upcoming(); track e.id) {
            <button class="text-left text-sm flex gap-2 items-start hover:underline" (click)="open(e, '')">
              <span class="badge badge-sm shrink-0" [class]="color(e)">{{ left(e) }}</span><span><span class="font-mono opacity-70">{{ e.date }}</span> {{ visIcon(e) }} {{ e.title }}</span></button>
          } @empty { <div class="text-sm opacity-60">{{ 'cal.none' | t }}</div> }
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
          <div class="font-semibold">{{ 'cal.undated' | t }}</div>
          @for (e of undated(); track e.id) {
            <div class="flex items-start gap-2 text-sm">
              @if (canEdit) { <input type="checkbox" class="checkbox checkbox-sm mt-0.5" [checked]="e.done" (change)="toggle(e)" /> }
              <button class="text-left hover:underline" [class.line-through]="e.done" [class.opacity-60]="e.done" (click)="open(e, '')">{{ visIcon(e) }} {{ e.title }}</button>
            </div>
          } @empty { <div class="text-sm opacity-60">{{ 'cal.none' | t }}</div> }
        </div></div>
      </div>
    </div>

    @if (f) {
      <dialog class="modal modal-open"><div class="modal-box max-w-lg">
        <h3 class="font-bold text-lg mb-3">{{ (f.id ? 'cal.edit' : 'cal.new') | t }}</h3>
        <div class="space-y-3">
          <label class="form-control"><span class="label-text">{{ 'cal.f.title' | t }}</span><input class="input input-bordered" maxlength="120" [(ngModel)]="f.title" [disabled]="!editable()" /></label>
          <div class="grid grid-cols-2 gap-3">
            <label class="form-control"><span class="label-text">{{ 'cal.f.date' | t }}</span><input type="date" class="input input-bordered" [(ngModel)]="f.date" [disabled]="!editable()" /></label>
            <label class="form-control"><span class="label-text">{{ 'cal.f.category' | t }}</span>
              <select class="select select-bordered" [(ngModel)]="f.category" [disabled]="!editable()">@for (c of cats; track c) { <option [value]="c">{{ 'cal.c.' + c | t }}</option> }</select></label>
          </div>
          <label class="form-control"><span class="label-text">{{ 'cal.f.remind' | t }}</span><input class="input input-bordered font-mono" [(ngModel)]="f.remind" placeholder="30, 7, 1" [disabled]="!editable()" />
            <span class="label-text-alt opacity-70 mt-1">{{ 'cal.f.remindHelp' | t }}</span></label>
          <div class="form-control">
            <span class="label-text">{{ 'cal.vis.title' | t }}</span>
            <div class="join w-full mt-1">
              @for (v of visOpts; track v.id) {
                <input type="radio" name="vis" class="join-item btn btn-sm grow" [attr.aria-label]="v.icon + ' ' + ('cal.vis.' + v.id | t)" [value]="v.id" [(ngModel)]="f.visibility" [disabled]="!editable() || !canShare()" />
              }
            </div>
            @if (f.visibility === 'roles') {
              <div class="flex flex-wrap gap-3 mt-2">
                @for (r of roles(); track r.name) {
                  <label class="label cursor-pointer gap-1 p-0"><input type="checkbox" class="checkbox checkbox-xs" [checked]="f.roles.includes(r.name)" (change)="toggleRole(r.name)" [disabled]="!editable() || !canShare()" /><span class="label-text text-sm">{{ r.label }}</span></label>
                }
              </div>
            }
            <span class="label-text-alt opacity-70 mt-1">{{ 'cal.vis.help.' + f.visibility | t }}</span>
            @if (f.id && f.owner_name) { <span class="label-text-alt opacity-60 mt-1">{{ 'cal.vis.owner' | t }}: {{ f.mine ? ('cal.vis.you' | t) : f.owner_name }}</span> }
          </div>
          <label class="form-control"><span class="label-text">{{ 'cal.f.notes' | t }}</span><textarea class="textarea textarea-bordered h-32" maxlength="2000" [(ngModel)]="f.notes" [disabled]="!editable()"></textarea></label>
          <label class="label cursor-pointer justify-start gap-2"><input type="checkbox" class="checkbox" [(ngModel)]="f.done" [disabled]="!editable()" /><span class="label-text">{{ 'cal.f.done' | t }}</span></label>
        </div>
        <div class="modal-action">
          @if (f.id && canDelete) { <button class="btn btn-error btn-outline btn-sm me-auto" (click)="remove()">{{ 'common.delete' | t }}</button> }
          <button class="btn btn-sm" (click)="f = null">{{ 'common.cancel' | t }}</button>
          @if (editable()) { <button class="btn btn-primary btn-sm" [disabled]="!f.title || (f.visibility === 'roles' && !f.roles.length)" (click)="save()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="f = null"></div></dialog>
    }
  `,
})
export class Calendar implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('calendar', 'create'); canEdit = this.auth.can('calendar', 'update'); canDelete = this.auth.can('calendar', 'delete');
  cats = ['renewal', 'check', 'task', 'other'];
  private all = signal<any[]>([]); today = signal(''); month = signal(new Date());
  roles = signal<{ name: string; label: string }[]>([]);
  visFilter = signal('');
  visOpts = [{ id: 'private', icon: '🔒' }, { id: 'roles', icon: '👥' }, { id: 'shared', icon: '🌐' }];
  visIcon = (e: any) => (e.visibility === 'private' ? '🔒' : e.visibility === 'roles' ? '👥' : '🌐');
  // Filtro: todos / solo los míos privados / solo los del equipo (compartidos o por rol).
  events = computed(() => { const f = this.visFilter(); return this.all().filter((e) => !f || (f === 'mine' ? e.visibility === 'private' : e.visibility !== 'private')); });
  canShare = () => !this.f?.id || !!this.f?.can_share;
  toggleRole(n: string) { const l = this.f.roles as string[]; this.f.roles = l.includes(n) ? l.filter((x) => x !== n) : [...l, n]; }
  showDoneSig = signal(false);
  get showDone() { return this.showDoneSig(); } set showDone(v: boolean) { this.showDoneSig.set(v); }
  f: any = null;
  editable = () => (this.f?.id ? this.canEdit : this.canCreate);
  color = (e: any) => COLOR[e.category] || 'badge-ghost';
  private visible = computed(() => this.events().filter((e) => this.showDoneSig() || !e.done));
  monthLabel = computed(() => { const t = new Intl.DateTimeFormat(this.i18n.lang(), { month: 'long', year: 'numeric' }).format(this.month()); return t.charAt(0).toUpperCase() + t.slice(1); }); // «Diciembre de 2026»
  weekdays = computed(() => { const f = new Intl.DateTimeFormat(this.i18n.lang(), { weekday: 'short', timeZone: 'UTC' }); return Array.from({ length: 7 }, (_, i) => f.format(new Date(Date.UTC(2024, 0, 1 + i)))); }); // semana desde el lunes
  cells = computed(() => {
    const m = this.month(), y = m.getFullYear(), mo = m.getMonth();
    const first = new Date(Date.UTC(y, mo, 1)), shift = (first.getUTCDay() + 6) % 7;
    const start = new Date(Date.UTC(y, mo, 1 - shift));
    const byDate = new Map<string, any[]>(); for (const e of this.visible()) if (e.date) { const l = byDate.get(e.date) || []; l.push(e); byDate.set(e.date, l); }
    return Array.from({ length: 42 }, (_, i) => { const d = new Date(start.getTime() + i * 86400e3), iso = d.toISOString().slice(0, 10); return { key: iso, date: iso, day: d.getUTCDate(), inMonth: d.getUTCMonth() === mo, events: byDate.get(iso) || [] }; });
  });
  upcoming = computed(() => this.events().filter((e) => !e.done && e.date && e.date >= this.today()).slice(0, 12));
  overdue = computed(() => this.events().filter((e) => !e.done && e.date && e.date < this.today()));
  undated = computed(() => this.visible().filter((e) => !e.date));
  left = (e: any) => { const n = Math.round((Date.parse(e.date) - Date.parse(this.today())) / 86400e3); return n === 0 ? this.i18n.t('cal.today') : `${n} d`; };

  async ngOnInit() { await this.load(); }
  async load() { const r: any = await this.act.run(() => this.api.get('/api/calendar')); if (r) { this.all.set(r.events); this.today.set(r.today); this.roles.set(r.roles || []); } }
  move(n: number) { const m = this.month(); this.month.set(new Date(m.getFullYear(), m.getMonth() + n, 1)); }
  goToday() { this.month.set(new Date()); }
  open(e: any, date: string) {
    this.f = e ? { ...e, date: e.date || '', remind: (e.remind || []).join(', '), roles: [...(e.roles || [])] }
      : { id: null, title: '', date, category: 'task', remind: date ? '1' : '', notes: '', done: false, visibility: 'private', roles: [] };
  }
  async save() {
    const f = this.f, body: any = { title: f.title, date: f.date || null, category: f.category, remind: f.remind, notes: f.notes, done: !!f.done };
    if (this.canShare()) { body.visibility = f.visibility; body.roles = f.visibility === 'roles' ? f.roles : []; }
    const r = await this.act.run(() => (f.id ? this.api.put(`/api/calendar/${f.id}`, body) : this.api.post('/api/calendar', body)), 'common.saved');
    if (r) { this.f = null; await this.load(); }
  }
  async toggle(e: any) { if (await this.act.run(() => this.api.put(`/api/calendar/${e.id}`, { done: !e.done }))) await this.load(); }
  async remove() {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    if (await this.act.run(() => this.api.delete(`/api/calendar/${this.f.id}`), 'common.saved')) { this.f = null; await this.load(); }
  }
}
