import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, LANGS, TPipe } from '../i18n/i18n';

const PLAT_ICON: Record<string, string> = { ios: '📱', android: '🤖', windows: '🪟', macos: '🍎', linux: '🐧', androidtv: '📺', appletv: '📺' };
type Link = { platform: string; url: string; label: string; recommended: boolean };

// Panel → 📲 Apps: las apps que ve el cliente en mivpn…/apps según su dispositivo. Se pueden agregar, editar,
// deshabilitar (no salen en ningún lado), ocultar (solo con su enlace directo) y eliminar.
@Component({
  selector: 'app-apps',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-2">
      <h1 class="text-2xl grow">📲 {{ 'apps.title' | t }}</h1>
      @if (d(); as d) { <a class="btn btn-sm" [href]="d.page_url" target="_blank" rel="noopener">↗ {{ 'apps.openPage' | t }}</a> }
      @if (auth.can('settings/apps', 'create')) { <button class="btn btn-primary btn-sm" (click)="edit(null)">+ {{ 'apps.new' | t }}</button> }
    </div>
    <p class="text-sm opacity-70 mb-4">{{ 'apps.intro' | t }}</p>
    @if (d(); as d) {
      <div class="overflow-x-auto bg-base-100 rounded-box shadow"><table class="table">
        <thead><tr><th>{{ 'apps.app' | t }}</th><th>{{ 'apps.platforms' | t }}</th><th>{{ 'apps.order' | t }}</th><th>{{ 'apps.state' | t }}</th><th></th></tr></thead>
        <tbody>
          @for (a of d.apps; track a.id) {
            <tr [class.opacity-50]="!a.enabled">
              <td><div class="flex items-center gap-3">
                @if (a.icon_url) { <img [src]="a.icon_url" alt="" class="w-9 h-9 rounded-lg object-contain bg-base-200" /> } @else { <span class="text-2xl w-9 text-center">{{ a.emoji || '📦' }}</span> }
                <div><div class="font-medium">{{ a.name }}</div><div class="text-xs opacity-60 max-w-xs truncate">{{ a.description?.[i18n.lang()] || a.description?.es || '' }}</div></div></div></td>
              <td><div class="flex flex-wrap gap-1">@for (p of platsOf(a); track p) { <span class="badge badge-sm" [class.badge-primary]="recOn(a, p)" [title]="('apps.p.' + p) | t">{{ icon(p) }} {{ 'apps.p.' + p | t }}</span> }</div></td>
              <td>{{ a.sort }}</td>
              <td>
                @if (!a.enabled) { <span class="badge badge-ghost badge-sm">{{ 'apps.disabled' | t }}</span> }
                @else if (a.hidden) { <span class="badge badge-warning badge-sm">🙈 {{ 'apps.hidden' | t }}</span> }
                @else { <span class="badge badge-success badge-sm">{{ 'apps.visible' | t }}</span> }
              </td>
              <td class="text-end whitespace-nowrap">
                @if (canEdit) {
                  <button class="btn btn-ghost btn-xs" [title]="(a.enabled ? 'apps.disable' : 'apps.enable') | t" (click)="patch(a, { enabled: !a.enabled })">{{ a.enabled ? '⏸' : '▶️' }}</button>
                  @if (a.enabled) { <button class="btn btn-ghost btn-xs" [title]="(a.hidden ? 'apps.show' : 'apps.hide') | t" (click)="patch(a, { hidden: !a.hidden })">{{ a.hidden ? '👁' : '🙈' }}</button> }
                  @if (a.hidden && a.enabled) { <button class="btn btn-ghost btn-xs" [title]="'apps.copyDirect' | t" (click)="act.copy(d.page_url + '?app=' + a.id)">🔗</button> }
                  <button class="btn btn-ghost btn-xs" (click)="edit(a)">✏️</button>
                }
                @if (auth.can('settings/apps', 'delete')) { <button class="btn btn-ghost btn-xs text-error" (click)="remove(a)">🗑</button> }
              </td>
            </tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table></div>
      <div class="alert mt-4 text-sm"><span>💡 {{ 'apps.help' | t }}</span></div>
    } @else { <div class="skeleton h-64 w-full"></div> }

    @if (f) {
      <div class="modal modal-open"><div class="modal-box max-w-3xl">
        <h3 class="font-bold text-lg mb-3">{{ (f.id ? 'apps.edit' : 'apps.new') | t }}</h3>
        <div class="grid gap-3 md:grid-cols-[1fr_6rem_6rem]">
          <label class="form-control"><span class="label-text">{{ 'apps.name' | t }}</span><input class="input input-bordered input-sm" maxlength="40" [(ngModel)]="f.name" /></label>
          <label class="form-control"><span class="label-text">{{ 'apps.emoji' | t }}</span><input class="input input-bordered input-sm text-center" maxlength="8" [(ngModel)]="f.emoji" /></label>
          <label class="form-control"><span class="label-text">{{ 'apps.order' | t }}</span><input type="number" class="input input-bordered input-sm" [(ngModel)]="f.sort" /></label>
        </div>
        @if (f.id) {
          <div class="flex items-center gap-3 mt-3">
            @if (f.icon_url) { <img [src]="f.icon_url" alt="" class="w-12 h-12 rounded-lg object-contain bg-base-200" /> } @else { <span class="text-3xl">{{ f.emoji || '📦' }}</span> }
            <label class="btn btn-xs">{{ 'apps.icon' | t }}<input type="file" class="hidden" accept="image/png,image/jpeg,image/webp" (change)="upload($event)" /></label>
            @if (f.icon_url) { <button class="btn btn-xs btn-ghost text-error" (click)="delIcon()">{{ 'shop.remove' | t }}</button> }
            <span class="text-xs opacity-60">PNG/JPG/WEBP · ≤ {{ d()?.icon?.max_kb }} KB · {{ 'apps.iconHint' | t }}</span>
          </div>
        } @else { <p class="text-xs opacity-60 mt-2">{{ 'apps.iconAfter' | t }}</p> }

        <div class="flex items-center gap-2 mt-4"><span class="font-semibold text-sm grow">{{ 'apps.description' | t }}</span>
          <select class="select select-bordered select-xs" [ngModel]="el()" (ngModelChange)="el.set($event)">@for (l of langs; track l.code) { <option [value]="l.code">{{ l.label }}{{ f.description[l.code] || f.guide[l.code] ? ' ✓' : '' }}</option> }</select></div>
        <textarea class="textarea textarea-bordered textarea-sm w-full mt-1" rows="2" maxlength="300" [(ngModel)]="f.description[el()]" [placeholder]="'apps.descriptionPh' | t"></textarea>
        <div class="font-semibold text-sm mt-3">📖 {{ 'apps.guide' | t }} ({{ langLabel() }})</div>
        <p class="text-xs opacity-60">{{ 'apps.guideHint' | t }}</p>
        <textarea class="textarea textarea-bordered textarea-sm w-full mt-1 leading-relaxed" rows="6" maxlength="3000" [(ngModel)]="f.guide[el()]" [placeholder]="'apps.guidePh' | t"></textarea>
        <label class="form-control mt-2"><span class="label-text text-sm">🎬 {{ 'apps.video' | t }}</span>
          <input class="input input-bordered input-sm font-mono text-xs" maxlength="300" placeholder="https://youtu.be/…" [(ngModel)]="f.video_url" /></label>

        <div class="font-semibold text-sm mt-4">{{ 'apps.links' | t }}</div>
        <p class="text-xs opacity-60">{{ 'apps.linksHint' | t }}</p>
        @for (l of f.links; track $index; let i = $index) {
          <div class="grid gap-2 md:grid-cols-[9rem_8rem_1fr_auto_auto] items-center mt-2">
            <select class="select select-bordered select-sm" [(ngModel)]="l.platform">@for (p of d()?.platforms || []; track p) { <option [value]="p">{{ icon(p) }} {{ 'apps.p.' + p | t }}</option> }</select>
            <input class="input input-bordered input-sm" maxlength="40" [placeholder]="'apps.label' | t" [(ngModel)]="l.label" />
            <input class="input input-bordered input-sm font-mono text-xs" maxlength="500" placeholder="https://…" [(ngModel)]="l.url" />
            <label class="label cursor-pointer gap-1 py-0" [title]="'apps.recommendedHint' | t"><input type="checkbox" class="checkbox checkbox-sm checkbox-primary" [(ngModel)]="l.recommended" /><span class="label-text text-xs">⭐</span></label>
            <button class="btn btn-ghost btn-xs text-error" (click)="f.links.splice(i, 1)">✕</button>
          </div>
        }
        <button class="btn btn-xs mt-2" (click)="f.links.push({ platform: 'android', url: '', label: '', recommended: false })">+ {{ 'apps.addLink' | t }}</button>

        <label class="form-control mt-4"><span class="label-text">{{ 'apps.deeplink' | t }}</span>
          <input class="input input-bordered input-sm font-mono text-xs" maxlength="300" placeholder="happ://add/{url}" [(ngModel)]="f.deeplink" /></label>
        <p class="text-xs opacity-60">{{ 'apps.deeplinkHint' | t }}</p>

        <div class="flex flex-wrap gap-4 mt-3">
          <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm toggle-success" [(ngModel)]="f.enabled" /><span class="label-text">{{ 'apps.enabledLbl' | t }}</span></label>
          <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm toggle-warning" [(ngModel)]="f.hidden" /><span class="label-text">🙈 {{ 'apps.hiddenLbl' | t }}</span></label>
        </div>
        <div class="modal-action">
          <button class="btn" (click)="f = null">{{ 'common.cancel' | t }}</button>
          <button class="btn btn-primary" (click)="save()">{{ 'common.save' | t }}</button>
        </div>
      </div></div>
    }`,
})
export class Apps implements OnInit {
  private api = inject(Api); act = inject(Act); auth = inject(Auth); i18n = inject(I18n);
  canEdit = this.auth.can('settings/apps', 'update');
  langs = LANGS;
  d = signal<any>(null); el = signal('es');
  f: any = null;
  icon = (p: string) => PLAT_ICON[p] || '•';
  langLabel = () => LANGS.find((l) => l.code === this.el())?.label || this.el();
  platsOf = (a: any) => [...new Set<string>((a.links || []).map((l: Link) => l.platform))];
  recOn = (a: any, p: string) => (a.links || []).some((l: Link) => l.platform === p && l.recommended);

  async ngOnInit() { this.el.set(this.i18n.lang()); await this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/apps-admin')); if (r) this.d.set(r); }
  edit(a: any) {
    this.f = a ? structuredClone({ ...a, description: a.description || {}, guide: a.guide || {}, video_url: a.video_url || '', links: a.links || [] })
      : { name: '', emoji: '', description: {}, guide: {}, video_url: '', links: [{ platform: 'android', url: '', label: '', recommended: true }], deeplink: '', enabled: true, hidden: false, sort: (this.d()?.apps?.length || 0) + 1 };
  }
  private body(f: any) {
    return { name: f.name, emoji: f.emoji, description: f.description, guide: f.guide, video_url: (f.video_url || '').trim(), deeplink: (f.deeplink || '').trim(), enabled: !!f.enabled, hidden: !!f.hidden, sort: Number(f.sort) || 0,
      links: f.links.filter((l: Link) => (l.url || '').trim()).map((l: Link) => ({ platform: l.platform, url: l.url.trim(), label: (l.label || '').trim(), recommended: !!l.recommended })) };
  }
  async save() {
    const f = this.f;
    const r = await this.act.run(() => (f.id ? this.api.put(`/api/apps-admin/${f.id}`, this.body(f)) : this.api.post('/api/apps-admin', this.body(f))), 'common.saved');
    if (r) { this.f = null; await this.load(); }
  }
  async patch(a: any, b: any) { if (await this.act.run(() => this.api.put(`/api/apps-admin/${a.id}`, b), 'common.saved')) await this.load(); }
  async remove(a: any) {
    if (!confirm(`${this.i18n.t('apps.deleteConfirm')} ${a.name}`)) return;
    if (await this.act.run(() => this.api.delete(`/api/apps-admin/${a.id}`), 'common.saved')) await this.load();
  }
  async upload(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = '';
    if (!file || !this.f?.id) return;
    const r: any = await this.act.run(() => this.api.upload(`/api/apps-admin/${this.f.id}/icon`, file), 'common.saved');
    if (r) { this.f.icon_url = r.icon_url; await this.load(); }
  }
  async delIcon() {
    if (await this.act.run(() => this.api.delete(`/api/apps-admin/${this.f.id}/icon`), 'common.saved')) { this.f.icon_url = null; await this.load(); }
  }
}
