import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Session } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';

type Link = { platform: string; url: string; label: string; recommended: boolean };
type App = { id: string; name: string; emoji: string; description: string; guide: string[]; video_url: string; links: Link[]; deeplink: string; icon_url: string | null };
const ICON: Record<string, string> = { ios: '📱', android: '🤖', windows: '🪟', macos: '🍎', linux: '🐧', androidtv: '📺', appletv: '📺' };
const ORDER = ['ios', 'android', 'windows', 'macos', 'linux', 'androidtv', 'appletv'];

// Qué dispositivo es (por el navegador). iPad moderno se presenta como Mac con pantalla táctil.
function detect(): string {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return /\bTV\b|AFT|BRAVIA|SmartTV|GoogleTV/i.test(ua) ? 'androidtv' : 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/AppleTV|tvOS/i.test(ua)) return 'appletv';
  if (/Windows/i.test(ua)) return 'windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macos';
  if (/Linux|X11/i.test(ua)) return 'linux';
  return 'android';
}

// Página pública de apps (mivpn…/apps). El mensaje de acceso trae …/apps#s=<token>: con eso cada app muestra
// «Añadir con un toque» y el enlace para copiar. El token va tras «#», así que nunca llega a ningún servidor.
@Component({
  selector: 'p-apps',
  imports: [TPipe, LangPicker, RouterLink],
  template: `
    <div [class]="embedded ? '' : 'min-h-screen bg-base-200 pb-10'">
      @if (embedded) {
        <h1 class="text-2xl font-bold mb-1">📲 {{ 'apps.title' | t }}</h1>
        <p class="text-sm opacity-70 mb-3">{{ 'apps.subtitle' | t }}</p>
      } @else {
      <header class="hero-bg text-white">
        <div class="max-w-4xl mx-auto px-4 py-3 flex items-center gap-2">
          <a routerLink="/" class="flex items-center gap-2 grow min-w-0">
            @if (s.info().logo_url) { <img [src]="s.info().logo_url" alt="" class="h-8 max-w-12 object-contain" /> } @else { <span class="text-2xl">🛡</span> }
            <span class="font-bold text-lg truncate">{{ s.info().brand || ('app.title' | t) }}</span>
          </a>
          <p-lang class="text-white" />
        </div>
        <div class="max-w-4xl mx-auto px-4 pb-6 pt-2">
          <h1 class="text-2xl md:text-3xl font-extrabold">📲 {{ 'apps.title' | t }}</h1>
          <p class="opacity-90 mt-1">{{ 'apps.subtitle' | t }}</p>
        </div>
      </header>
      }

      <main [class]="embedded ? 'space-y-4' : 'max-w-4xl mx-auto px-4 -mt-3 space-y-4'">
        <!-- Plataformas -->
        <div class="flex flex-wrap gap-2 bg-base-100 rounded-box shadow p-2">
          @for (p of platforms(); track p) {
            <button class="btn btn-sm" [class.btn-primary]="plat() === p" [class.btn-ghost]="plat() !== p" (click)="plat.set(p)">
              {{ icon(p) }} {{ 'apps.p.' + p | t }} @if (p === detected) { <span class="badge badge-xs">{{ 'apps.yours' | t }}</span> }
            </button>
          }
        </div>

        @if (subUrl()) {
          <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
            <div class="flex flex-wrap items-center gap-2"><div class="font-semibold grow">🔗 {{ 'apps.yourLink' | t }}</div>
              @if (subs().length > 1) {
                <select class="select select-bordered select-sm" [value]="subId()" (change)="pickSub($any($event.target).value)">
                  @for (x of subs(); track x.id) { <option [value]="x.id">{{ x.label || x.plan_name || x.id.slice(0, 8) }}</option> }
                </select>
              }</div>
            <div class="flex gap-2"><code class="mono text-xs bg-base-200 rounded p-2 grow">{{ subUrl() }}</code>
              <button class="btn btn-sm" (click)="copy(subUrl())">{{ copied() ? '✓' : ('apps.copy' | t) }}</button></div>
            <p class="text-xs text-warning">⚠️ {{ 'apps.private' | t }}</p>
          </div></div>
        }

        <ol class="steps steps-vertical md:steps-horizontal w-full text-sm">
          <li class="step step-primary">{{ 'apps.step1' | t }}</li>
          <li class="step step-primary">{{ (subUrl() ? 'apps.step2one' : 'apps.step2') | t }}</li>
          <li class="step step-primary">{{ 'apps.step3' | t }}</li>
        </ol>

        @if (loading()) { <div class="skeleton h-40 w-full"></div> }
        @for (a of shown(); track a.id) {
          <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
            <div class="flex items-start gap-3">
              @if (a.icon_url) { <img [src]="a.icon_url" alt="" class="w-14 h-14 rounded-xl object-contain bg-base-200 shrink-0" /> } @else { <div class="w-14 h-14 rounded-xl bg-base-200 grid place-items-center text-3xl shrink-0">{{ a.emoji || '📦' }}</div> }
              <div class="grow min-w-0">
                <div class="flex flex-wrap items-center gap-2"><h2 class="font-bold text-lg">{{ a.name }}</h2>
                  @if (isRec(a)) { <span class="badge badge-primary badge-sm">⭐ {{ 'apps.recommended' | t }}</span> }</div>
                @if (a.description) { <p class="text-sm opacity-80">{{ a.description }}</p> }
              </div>
            </div>
            <div class="flex flex-wrap gap-2">
              @for (l of linksOf(a); track l.url) {
                <a class="btn btn-sm" [class.btn-primary]="l.recommended" [class.btn-outline]="!l.recommended" [href]="l.url" target="_blank" rel="noopener">⬇️ {{ l.label || ('apps.download' | t) }}</a>
              }
              @if (subUrl() && a.deeplink) { <button class="btn btn-sm btn-accent" (click)="openApp(a)">⚡ {{ 'apps.addOne' | t }}</button> }
            </div>
            @if (a.guide.length || a.video_url) {
              <details class="collapse collapse-arrow bg-base-200 rounded-box" [open]="shown().length === 1">
                <summary class="collapse-title text-sm font-semibold min-h-0 py-3">📖 {{ 'apps.howTo' | t }} {{ a.name }}</summary>
                <div class="collapse-content text-sm">
                  <ol class="list-decimal ms-5 space-y-2">@for (st of a.guide; track $index) { <li>{{ st }}</li> }</ol>
                  @if (a.video_url) { <a class="btn btn-sm btn-ghost mt-2" [href]="a.video_url" target="_blank" rel="noopener">🎬 {{ 'apps.video' | t }}</a> }
                </div>
              </details>
            }
          </div></div>
        } @empty {
          @if (!loading()) { <div class="card bg-base-100 shadow"><div class="card-body text-center opacity-70">{{ 'apps.none' | t }}</div></div> }
        }

        @if (!subUrl() && !embedded) {
          <div class="text-sm opacity-80 text-center">{{ 'apps.whereLink' | t }} <a class="link" routerLink="/">{{ 'apps.myAccount' | t }}</a></div>
        }
      </main>
    </div>`,
})
export class AppsPage implements OnInit {
  private api = inject(Api); private route = inject(ActivatedRoute);
  s = inject(Session); i18n = inject(I18n);
  apps = signal<App[]>([]); loading = signal(true); copied = signal(false);
  plat = signal('android'); subUrl = signal('');
  // Dentro de la cuenta (menú «Apps»): sin cabecera propia y con el enlace de la suscripción del cliente.
  embedded = !!this.route.snapshot.data['embedded'];
  subs = signal<any[]>([]); subId = signal('');
  detected = detect();
  icon = (p: string) => ICON[p] || '•';

  platforms = computed(() => { const have = new Set(this.apps().flatMap((a) => a.links.map((l) => l.platform))); return ORDER.filter((p) => have.has(p)); });
  linksOf = (a: App) => a.links.filter((l) => l.platform === this.plat());
  isRec = (a: App) => this.linksOf(a).some((l) => l.recommended);
  // Las de la plataforma elegida; primero las recomendadas, luego en el orden del panel.
  shown = computed(() => this.apps().filter((a) => this.linksOf(a).length).sort((x, y) => Number(this.isRec(y)) - Number(this.isRec(x))));

  private first = true;
  constructor() { effect(() => { const l = this.i18n.lang(); if (!this.first) untracked(() => this.fetch(l)); }); }
  async ngOnInit() {
    await this.fetch(this.i18n.lang()); this.first = false;
    if (this.embedded && !this.subUrl()) {
      try {
        const st: any = await this.api.get('/api/portal/status');
        const list = (st.subscriptions || []).filter((x: any) => x.status !== 'revoked' && x.status !== 'suspended');
        this.subs.set(list);
        if (list.length) await this.pickSub(list[0].id);
      } catch { /* sin suscripción: solo descargas */ }
    }
  }
  async pickSub(id: string) {
    this.subId.set(id);
    try { const a: any = await this.api.get(`/api/portal/subscriptions/${id}/access`); this.subUrl.set(a.url); } catch { /* */ }
  }
  private async fetch(lang: string) {
    const m = /(?:^|&)s=([A-Za-z0-9_-]{16,80})/.exec(location.hash.slice(1));
    const only = this.route.snapshot.queryParamMap.get('app') || undefined;
    try {
      const r: any = await this.api.get('/api/portal/apps', { lang, app: only });
      this.apps.set(r.apps || []);
      if (m) this.subUrl.set(`${r.sub_base}${m[1]}`);
      if (this.first) { const ps = this.platforms(); this.plat.set(ps.includes(this.detected) ? this.detected : ps[0] || 'android'); }
    } catch { /* sin conexión */ } finally { this.loading.set(false); }
  }
  // Enlace para importar: {url} tal cual o {url_enc} codificado (la app ya fue validada en el panel).
  openApp(a: App) {
    const u = this.subUrl(); if (!u || !a.deeplink) return;
    location.href = a.deeplink.split('{url_enc}').join(encodeURIComponent(u)).split('{url}').join(u);
  }
  async copy(t: string) { try { await navigator.clipboard.writeText(t); this.copied.set(true); setTimeout(() => this.copied.set(false), 2000); } catch { prompt('', t); } }
}
