import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

type Field = 'sub_title' | 'support_url' | 'profile_web_url';
type Form = Record<Field, string>;
type Texts = Record<string, string>;
type ThemeMode = 'none' | 'custom' | 'reset';
type ListMode = 'user' | 'expanded' | 'locked';
type General = Form & { announce: Texts; apps: Texts; happ_theme_mode: ThemeMode; happ_theme: Record<string, unknown> | null; happ_list: ListMode; updatedAt: string | null; updatedBy: string | null };
type Defaults = Form & { announce: Texts; apps: Texts };
// Enlaces de descarga de Happ que van en el mensaje de acceso al cliente (mismo orden que el backend).
const APP_KEYS = ['ios', 'ios_global', 'android', 'android_apk', 'windows', 'macos'];
const FIELDS: Field[] = ['sub_title', 'support_url', 'profile_web_url'];
const EMPTY: Form = { sub_title: '', support_url: '', profile_web_url: '' };

// Textos por idioma sin vacíos ni espacios sobrantes (así se comparan y se guardan).
const clean = (m: Texts) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, (v || '').trim()]).filter(([, v]) => v));
const same = (a: Texts, b: Texts) => { const x = clean(a), y = clean(b); return Object.keys(x).length === Object.keys(y).length && Object.keys(x).every((k) => x[k] === y[k]); };

// Ajustes generales: cómo ven los clientes su suscripción en Happ, v2rayN, FlClashX, etc.
// Un campo vacío usa el valor del servidor (.env o texto por defecto), que se muestra como referencia.
@Component({
  selector: 'app-settings',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <h1 class="text-2xl mb-1">{{ 'set.title' | t }}</h1>
    <p class="text-sm opacity-70 mb-4">{{ 'set.applyHint' | t }}</p>
    @if (loadError()) {
      <div class="alert alert-error mb-4 text-sm"><span class="grow">{{ 'set.loadError' | t }}</span><button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button></div>
    }

    <div class="grid gap-4 lg:grid-cols-5">
      <div class="card bg-base-100 shadow lg:col-span-3"><div class="card-body gap-4 p-5">
        <h2 class="font-semibold">{{ 'set.appsSection' | t }}</h2>

        <label class="form-control">
          <span class="label-text font-medium">{{ 'set.subTitle' | t }}</span>
          <input class="input input-bordered" [maxlength]="max()" [disabled]="!canEdit()" [placeholder]="defaults().sub_title"
                 [ngModel]="f().sub_title" (ngModelChange)="set('sub_title', $event)" />
          <span class="label-text-alt opacity-70 mt-1">{{ 'set.subTitleHint' | t }} ({{ count() }}/{{ max() }})</span>
          <span class="label-text-alt opacity-60">{{ 'set.default' | t }} <span class="mono">{{ defaults().sub_title || ('common.none' | t) }}</span></span>
        </label>
        <div class="form-control">
          <span class="label-text font-medium">{{ 'set.titleMode' | t }}</span>
          <div class="flex flex-col gap-1 mt-1">
            <label class="label cursor-pointer justify-start gap-2 py-0"><input type="radio" class="radio radio-sm" name="tmode" [disabled]="!canEdit()" [checked]="titleMode() === 'name'" (change)="titleMode.set('name')" /><span class="label-text">{{ 'set.titleName' | t }} <span class="opacity-60 mono text-xs">{{ exampleTitle() }}</span></span></label>
            <label class="label cursor-pointer justify-start gap-2 py-0"><input type="radio" class="radio radio-sm" name="tmode" [disabled]="!canEdit()" [checked]="titleMode() === 'brand'" (change)="titleMode.set('brand')" /><span class="label-text">{{ 'set.titleBrand' | t }}</span></label>
          </div>
          <span class="label-text-alt opacity-70 mt-1">{{ 'set.titleHint' | t }}</span>
        </div>

        <div class="form-control">
          <div class="flex items-center gap-2">
            <span class="label-text font-medium grow">{{ 'set.announce' | t }}</span>
            <select class="select select-bordered select-xs" [attr.aria-label]="'common.language' | t" [ngModel]="annLang()" (ngModelChange)="annLang.set($event)">
              @for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}{{ (ann()[l.code] || '').trim() ? ' ✎' : '' }}</option> }
            </select>
          </div>
          <textarea class="textarea textarea-bordered mt-1" rows="3" [maxlength]="maxAnn()" [disabled]="!canEdit()"
                    [attr.dir]="annLang() === 'ar' ? 'rtl' : 'ltr'" [placeholder]="defaults().announce[annLang()] || ''"
                    [ngModel]="ann()[annLang()] || ''" (ngModelChange)="setAnn($event)"></textarea>
          <span class="label-text-alt opacity-70 mt-1">{{ 'set.announceHint' | t }} ({{ annCount() }}/{{ maxAnn() }})</span>
        </div>

        <label class="form-control">
          <span class="label-text font-medium">{{ 'set.supportUrl' | t }}</span>
          <input class="input input-bordered mono" type="url" [disabled]="!canEdit()" [placeholder]="defaults().support_url || 'https://t.me/…'"
                 [ngModel]="f().support_url" (ngModelChange)="set('support_url', $event)" />
          <span class="label-text-alt opacity-70 mt-1">{{ 'set.supportUrlHint' | t }}</span>
          <span class="label-text-alt opacity-60">{{ 'set.default' | t }} <span class="mono">{{ defaults().support_url || ('common.none' | t) }}</span></span>
        </label>

        <label class="form-control">
          <span class="label-text font-medium">{{ 'set.profileUrl' | t }}</span>
          <input class="input input-bordered mono" type="url" [disabled]="!canEdit()" [placeholder]="defaults().profile_web_url || 'https://t.me/…'"
                 [ngModel]="f().profile_web_url" (ngModelChange)="set('profile_web_url', $event)" />
          <span class="label-text-alt opacity-70 mt-1">{{ 'set.profileUrlHint' | t }}</span>
          <span class="label-text-alt opacity-60">{{ 'set.default' | t }} <span class="mono">{{ defaults().profile_web_url || ('common.none' | t) }}</span></span>
        </label>

        <div class="divider my-0"></div>
        <h2 class="font-semibold">{{ 'set.dlSection' | t }}</h2>
        <!-- Las descargas ya no van una por una en el mensaje: se gestionan en 📲 Apps y el cliente recibe un solo enlace. -->
        <a class="alert alert-info text-sm" routerLink="/apps">📲 <span>{{ 'set.dlMoved' | t }} →</span></a>

        <div class="divider my-0"></div>
        <h2 class="font-semibold">{{ 'set.happSection' | t }}</h2>
        @if (!happProvider()) { <div class="alert alert-warning text-sm">{{ 'set.needsProvider' | t }}</div> }

        <div class="form-control">
          <span class="label-text font-medium">{{ 'set.list' | t }}</span>
          <div class="flex flex-col gap-1 mt-1">
            @for (m of listModes; track m) {
              <label class="label cursor-pointer justify-start gap-2 py-1">
                <input type="radio" class="radio radio-sm" name="happList" [value]="m" [disabled]="!canEdit()" [ngModel]="list()" (ngModelChange)="list.set($event)" />
                <span class="label-text">{{ ('set.list.' + m) | t }}</span>
              </label>
            }
          </div>
        </div>

        <div class="form-control">
          <span class="label-text font-medium">{{ 'set.theme' | t }}</span>
          <div class="flex flex-col gap-1 mt-1">
            @for (m of themeModes; track m) {
              <label class="label cursor-pointer justify-start gap-2 py-1">
                <input type="radio" class="radio radio-sm" name="happTheme" [value]="m" [disabled]="!canEdit()" [ngModel]="themeMode()" (ngModelChange)="themeMode.set($event)" />
                <span class="label-text">{{ ('set.theme.' + m) | t }}</span>
              </label>
            }
          </div>
          @if (themeMode() === 'custom') {
            <textarea class="textarea textarea-bordered mono text-xs mt-1" rows="6" [disabled]="!canEdit()" placeholder='{ "backgroundColors": ["#21003D67", "#5A4BB0FF"], ... }'
                      [ngModel]="themeText()" (ngModelChange)="themeText.set($event)"></textarea>
            @if (themeError()) { <span class="label-text-alt text-error mt-1">{{ 'set.themeInvalid' | t }}</span> }
          }
          <span class="label-text-alt opacity-70 mt-1">{{ 'set.themeHint' | t }}</span>
        </div>

        @if (canEdit()) {
          <div class="card-actions justify-end">
            <button class="btn btn-ghost btn-sm" [disabled]="!dirty()" (click)="reset()">{{ 'common.cancel' | t }}</button>
            <button class="btn btn-primary btn-sm" [disabled]="!dirty() || themeError()" (click)="save()">{{ 'common.save' | t }}</button>
          </div>
        } @else { <div class="alert alert-info text-sm">{{ 'common.forbidden' | t }}</div> }
        @if (saved()?.updatedAt) {
          <p class="text-xs opacity-60">{{ 'set.lastChange' | t }}: {{ i18n.date(saved()?.updatedAt) }} · {{ saved()?.updatedBy || ('common.none' | t) }}</p>
        }
      </div></div>

      <div class="lg:col-span-2">
        <div class="text-sm opacity-70 mb-2">{{ 'set.preview' | t }}</div>
        <div class="rounded-2xl p-4 text-white shadow" [style.background]="previewBg()">
          <div class="text-lg font-semibold truncate" [title]="shownTitle()">{{ shownTitle() }}</div>
          <div class="text-xs opacity-70 mb-3">Autoupdate - 1 h.</div>
          <div class="flex items-center gap-3 rounded-t-lg bg-black/30 px-3 py-2">
            <span class="text-lg" [class.opacity-30]="!shownProfile()" [title]="shownProfile() || ''">ⓘ</span>
            <span class="grow text-xs opacity-80 text-center">10 MB / ∞</span>
            <span class="text-lg" [class.opacity-30]="!shownSupport()" [title]="shownSupport() || ''">✈</span>
          </div>
          <div class="rounded-b-lg bg-black/20 px-3 py-2 text-xs text-center whitespace-pre-line" [attr.dir]="annLang() === 'ar' ? 'rtl' : 'ltr'">{{ shownAnnounce() }}</div>
          <div class="mt-3 rounded-lg bg-black/20 px-3 py-2 text-xs flex items-center gap-2">
            <span>{{ list() === 'locked' ? '▼' : (list() === 'expanded' ? '▼' : '▸ ▼') }}</span><span class="opacity-80">{{ ('set.list.' + list()) | t }}</span>
          </div>
          <ul class="text-xs mt-3 space-y-1 opacity-90">
            <li>ⓘ → <span class="mono break-all">{{ shownProfile() || ('set.noLink' | t) }}</span></li>
            <li>✈ → <span class="mono break-all">{{ shownSupport() || ('set.noLink' | t) }}</span></li>
          </ul>
        </div>
      </div>
    </div>`,
})
export class Settings implements OnInit {
  private api = inject(Api); private act = inject(Act); i18n = inject(I18n);
  auth = inject(Auth);
  langs = LANGS;
  saved = signal<General | null>(null);
  defaults = signal<Defaults>({ ...EMPTY, announce: {}, apps: {} });
  appKeys = APP_KEYS;
  apps = signal<Texts>({});
  max = signal(60);
  maxAnn = signal(200);
  f = signal<Form>({ ...EMPTY });
  ann = signal<Texts>({});
  annLang = signal<string>(this.i18n.lang());
  listModes: ListMode[] = ['user', 'expanded', 'locked'];
  themeModes: ThemeMode[] = ['none', 'custom', 'reset'];
  list = signal<ListMode>('user');
  titleMode = signal<'name' | 'brand'>('name');
  exampleTitle = () => `${((this.f().sub_title.trim() || this.defaults().sub_title || 'VPN').split('|')[0] || '').trim()} · Margarita Salazar`;
  themeMode = signal<ThemeMode>('none');
  themeText = signal('');
  happProvider = signal(true);
  loadError = signal(false);

  canEdit = () => this.auth.can('settings/general', 'update');
  count = computed(() => [...this.f().sub_title].length);
  annCount = computed(() => [...(this.ann()[this.annLang()] || '')].length);
  dirty = computed(() => {
    const s = this.saved(); const f = this.f();
    return !!s && (FIELDS.some((k) => f[k].trim() !== (s[k] || '')) || !same(this.ann(), s.announce || {}) || !same(this.apps(), s.apps || {})
      || this.list() !== (s.happ_list || 'user') || this.titleMode() !== ((s as any).sub_title_mode || 'name') || this.themeMode() !== (s.happ_theme_mode || 'none') || this.themeChanged());
  });
  private themeChanged = computed(() => {
    const s = this.saved(); const o = this.themeObj();
    return JSON.stringify(o) !== JSON.stringify(s?.happ_theme ?? null) && !(this.themeMode() !== 'custom' && !this.themeText().trim());
  });
  // El tema se pega tal como lo exporta Happ; aquí solo se comprueba que sea un objeto JSON.
  themeObj = computed<Record<string, unknown> | null>(() => {
    const t = this.themeText().trim(); if (!t) return null;
    try { const o = JSON.parse(t); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
  });
  themeError = computed(() => this.themeMode() === 'custom' && !this.themeObj());
  // Fondo de la vista previa: los colores del tema pegado (#RRGGBBAA vale en CSS) o el morado por defecto.
  previewBg = computed(() => {
    const c = this.themeMode() === 'custom' ? (this.themeObj()?.['backgroundColors'] as unknown) : null;
    const cols = Array.isArray(c) ? c.filter((x) => typeof x === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(x)) : [];
    const ang = Number(this.themeObj()?.['backgroundGradientRotationAngle']);
    if (cols.length >= 2) return `linear-gradient(${Number.isFinite(ang) ? 90 + ang : 160}deg, ${cols.join(', ')})`;
    if (cols.length === 1) return cols[0] as string;
    return 'linear-gradient(160deg, #3b2f7a, #5a4bb0)';
  });
  // Lo que verá el cliente: lo escrito o, si está vacío, el valor del servidor.
  shownTitle = computed(() => this.f().sub_title.trim() || this.defaults().sub_title);
  shownSupport = computed(() => this.f().support_url.trim() || this.defaults().support_url);
  shownProfile = computed(() => this.f().profile_web_url.trim() || this.defaults().profile_web_url);
  shownAnnounce = computed(() => (this.ann()[this.annLang()] || '').trim() || this.defaults().announce[this.annLang()] || '');

  ngOnInit() { this.load(); }
  set(k: Field, v: string) { this.f.update((x) => ({ ...x, [k]: v ?? '' })); }
  setApp(k: string, v: string) { this.apps.update((m) => ({ ...m, [k]: v ?? '' })); }
  setAnn(v: string) { const l = this.annLang(); this.ann.update((m) => ({ ...m, [l]: v ?? '' })); }
  async load() {
    const r = await this.act.run(() => this.api.get('/api/settings/general'));
    // Sin datos del servidor no se puede guardar: se dice por qué en vez de dejar el botón apagado sin más.
    this.loadError.set(!r);
    if (r) this.apply(r);
  }
  private apply(r: { settings: General; defaults: Defaults; limits?: { sub_title?: number; announce?: number }; happ_provider?: boolean }) {
    this.happProvider.set(r.happ_provider !== false);
    this.saved.set(r.settings);
    this.defaults.set({ ...EMPTY, ...r.defaults, announce: r.defaults?.announce || {}, apps: r.defaults?.apps || {} });
    this.max.set(r.limits?.sub_title || 60);
    this.maxAnn.set(r.limits?.announce || 200);
    this.reset();
  }
  reset() {
    const s = this.saved(); if (!s) return;
    this.f.set({ sub_title: s.sub_title || '', support_url: s.support_url || '', profile_web_url: s.profile_web_url || '' });
    this.ann.set({ ...(s.announce || {}) });
    this.apps.set({ ...(s.apps || {}) });
    this.list.set(s.happ_list || 'user');
    this.titleMode.set((s as any).sub_title_mode === 'brand' ? 'brand' : 'name');
    this.themeMode.set(s.happ_theme_mode || 'none');
    this.themeText.set(s.happ_theme ? JSON.stringify(s.happ_theme, null, 2) : '');
  }
  async save() {
    const s = this.saved(); const f = this.f(); const body: Partial<Form> & { announce?: Texts } = {};
    for (const k of FIELDS) if (f[k].trim() !== (s?.[k] || '')) body[k] = f[k].trim();
    if (!same(this.ann(), s?.announce || {})) body.announce = clean(this.ann());
    if (!same(this.apps(), s?.apps || {})) (body as Record<string, unknown>)['apps'] = clean(this.apps());
    const extra: Record<string, unknown> = {};
    if (this.list() !== (s?.happ_list || 'user')) extra['happ_list'] = this.list();
    if (this.titleMode() !== ((s as any)?.sub_title_mode || 'name')) extra['sub_title_mode'] = this.titleMode();
    if (this.themeMode() === 'custom' && this.themeChanged()) extra['happ_theme'] = this.themeObj();
    if (this.themeMode() !== (s?.happ_theme_mode || 'none')) extra['happ_theme_mode'] = this.themeMode();
    Object.assign(body, extra);
    const r = await this.act.run(() => this.api.patch('/api/settings/general', body), 'common.saved');
    if (r) this.apply(r);
  }
}
