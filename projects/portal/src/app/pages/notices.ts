import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { I18n, TPipe } from '../core/i18n';
import { Push } from '../core/push';

// Avisos del servicio (mantenimiento, incidencias) y activar las notificaciones push en este dispositivo.
@Component({
  selector: 'p-notices',
  imports: [TPipe],
  template: `
    <h1 class="text-xl font-bold mb-3">🔔 {{ 'nt.title' | t }}</h1>
    <div class="card bg-base-100 shadow mb-4"><div class="card-body gap-2">
      <div class="font-semibold">{{ 'nt.pushTitle' | t }}</div>
      @if (!push.supported) {
        <p class="text-sm">{{ (push.ios && !push.standalone ? 'nt.iosInstall' : 'nt.noPush') | t }}</p>
      } @else if (push.enabled()) {
        <div class="alert alert-success text-sm">✅ {{ 'nt.pushOn' | t }}</div>
        <div class="flex gap-2"><button class="btn btn-sm" (click)="test()">{{ 'nt.pushTest' | t }}</button><button class="btn btn-sm btn-ghost" (click)="off()">{{ 'nt.pushOff' | t }}</button></div>
      } @else {
        <p class="text-sm opacity-80">{{ 'nt.pushWhy' | t }}</p>
        @if (push.denied()) { <div class="alert alert-warning text-sm">{{ 'nt.pushDenied' | t }}</div> }
        <button class="btn btn-primary btn-sm w-fit" [disabled]="busy()" (click)="on()">🔔 {{ 'nt.pushOnBtn' | t }}</button>
      }
      @if (msg()) { <div class="text-sm">{{ msg() }}</div> }
      <p class="text-xs opacity-60">{{ 'nt.alsoBots' | t }}</p>
    </div></div>

    @for (n of items(); track n.id) {
      <div class="card shadow mb-3" [class.bg-warning]="n.active && n.kind !== 'info'" [class.bg-base-100]="!n.active || n.kind === 'info'" [class.text-warning-content]="n.active && n.kind !== 'info'"><div class="card-body p-4 gap-1">
        <div class="flex gap-2 items-start"><div class="font-semibold grow">{{ n.title }}</div>@if (n.active) { <span class="badge badge-sm">{{ 'nt.now' | t }}</span> }</div>
        <div class="whitespace-pre-line text-sm">{{ n.text }}</div>
        @if (n.win) { <div class="text-xs opacity-80">{{ n.win }}</div> }
        <div class="text-xs opacity-60">{{ i18n.date(n.sent_at) }}</div>
      </div></div>
    } @empty { <p class="opacity-60 text-sm">{{ 'nt.none' | t }}</p> }`,
})
export class NoticesPage implements OnInit {
  private api = inject(Api); push = inject(Push); i18n = inject(I18n);
  items = signal<any[]>([]); busy = signal(false); msg = signal('');
  async ngOnInit() { this.push.refresh(); const r = await this.api.get('/api/portal/notices').catch(() => null); if (r) this.items.set(r.history); }
  async on() { this.busy.set(true); this.msg.set(''); try { if (await this.push.enable()) { await this.push.test().catch(() => null); this.msg.set(this.i18n.t('nt.pushSent')); } } catch { this.msg.set(this.i18n.t('common.error')); } finally { this.busy.set(false); } }
  async off() { await this.push.disable(); }
  async test() { const r: any = await this.push.test().catch(() => null); this.msg.set(r && r.sent ? this.i18n.t('nt.pushSent') : this.i18n.t('common.error')); }
}
