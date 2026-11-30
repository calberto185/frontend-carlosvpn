import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

const STATES = ['pending', 'sending', 'sent', 'failed', 'expired'];
const CLS: Record<string, string> = { pending: 'badge-warning', sending: 'badge-info', sent: 'badge-success', failed: 'badge-error', expired: 'badge-ghost' };

@Component({
  selector: 'app-notifications',
  imports: [FormsModule, TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-1"><h1 class="text-2xl grow">{{ 'notif.title' | t }}</h1>
      <select class="select select-bordered select-sm" [ngModel]="state()" (ngModelChange)="state.set($event); load()">
        <option value="">{{ 'notif.all' | t }}</option>
        @for (s of states; track s) { <option [value]="s">{{ 'notif.s.' + s | t }}</option> }</select>
      <select class="select select-bordered select-sm" [ngModel]="channel()" (ngModelChange)="channel.set($event); load()">
        <option value="">{{ 'notif.all' | t }}</option>
        @for (c of channels; track c) { <option [value]="c">{{ c }}</option> }</select>
      <button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button>
      @if (canEdit()) { <button class="btn btn-sm btn-primary" (click)="run()">{{ 'notif.run' | t }}</button> }</div>
    <p class="text-sm opacity-70 mb-1">{{ 'notif.hint' | t }}</p>
    <p class="text-xs opacity-60 mb-3">{{ 'notif.graceDays' | t }}: {{ cfg().grace_days }} · {{ 'notif.offsets' | t }}: {{ (cfg().notify_days || []).join(', ') }}</p>
    @if (cfg().email_configured === false) { <div class="alert alert-warning text-sm mb-3">{{ 'notif.emailOff' | t }}</div> }
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th>{{ 'notif.channel' | t }}</th><th>{{ 'notif.to' | t }}</th><th>{{ 'notif.when' | t }}</th><th>{{ 'common.language' | t }}</th><th>{{ 'notif.state' | t }}</th><th>{{ 'notif.attempts' | t }}</th><th></th></tr></thead>
        <tbody>
          @for (n of list(); track n.id) {
            <tr class="hover cursor-pointer" (click)="open.set(n)">
              <td>{{ n.channel }}</td><td class="mono">{{ n.to }}</td><td>{{ n.k }}</td><td>{{ n.lang }}</td>
              <td><span class="badge" [class]="cls(n.state)" [title]="n.error || ''">{{ 'notif.s.' + n.state | t }}</span></td>
              <td>{{ n.attempts }}</td>
              <td class="text-end">@if (canEdit() && (n.state === 'failed' || n.state === 'expired')) { <button class="btn btn-xs" (click)="retry(n); $event.stopPropagation()">{{ 'notif.retry' | t }}</button> }</td>
            </tr>
          } @empty { <tr><td colspan="7" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>
    @if (open(); as n) {
      <div class="modal modal-open" (click)="open.set(null)"><div class="modal-box" (click)="$event.stopPropagation()">
        <h3 class="font-bold">{{ n.channel }} · {{ n.to }}</h3>
        <p class="text-xs opacity-60 mb-2">{{ i18n.day(n.createdAt) }} · {{ 'notif.when' | t }}: {{ n.k }}</p>
        <div class="whitespace-pre-wrap bg-base-200 rounded p-3 text-sm" [attr.dir]="n.lang === 'ar' ? 'rtl' : 'ltr'">{{ n.text }}</div>
        @if (n.error) { <p class="text-error text-sm mt-2">{{ 'notif.error' | t }}: {{ n.error }}</p> }
        <div class="modal-action"><button class="btn" (click)="open.set(null)">{{ 'common.close' | t }}</button></div>
      </div></div>
    }`,
})
export class Notifications implements OnInit {
  private api = inject(Api); private act = inject(Act);
  auth = inject(Auth); i18n = inject(I18n);
  states = STATES; channels = ['telegram', 'whatsapp', 'email'];
  list = signal<any[]>([]); cfg = signal<any>({}); open = signal<any>(null); state = signal(''); channel = signal('');
  canEdit = () => this.auth.can('notifications', 'update');
  cls = (s: string) => CLS[s] ?? '';
  ngOnInit() { this.load(); }
  async load() {
    const q = new URLSearchParams(); if (this.state()) q.set('state', this.state()); if (this.channel()) q.set('channel', this.channel());
    const r = await this.act.run(() => this.api.get(`/api/notifications?${q}`));
    if (r) { this.list.set(r.notifications); this.cfg.set(r.config || {}); }
  }
  async retry(n: any) { if (await this.act.run(() => this.api.post(`/api/notifications/${n.id}/retry`))) this.load(); }
  async run() { if (await this.act.run(() => this.api.post('/api/notifications/run'), 'notif.ranOk')) this.load(); }
}
