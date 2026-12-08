import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Session, shopUrl } from '../core/session';
import { RouterLink } from '@angular/router';
import { I18n, TPipe } from '../core/i18n';

// Mis pagos: fecha, plan, monto y estado.
@Component({
  selector: 'p-payments',
  imports: [TPipe, RouterLink],
  template: `
    <h1 class="text-2xl mb-3">💳 {{ 'pay.title' | t }}</h1>
    @if (list(); as l) {
      <div class="bg-base-100 rounded-box shadow divide-y divide-base-300">
        @for (p of l; track p.id) {
          <div class="flex items-center gap-3 p-3 text-sm">
            <div class="grow"><div class="font-medium">{{ p.amount }} {{ p.currency }}</div><div class="text-xs opacity-60">{{ i18n.date(p.createdAt) }} · {{ p.plan_id }}@if (p.days) { · {{ p.days }} d }</div>@if (p.period) { <div class="text-xs">📅 {{ i18n.day(p.period.from) }} → {{ i18n.day(p.period.to) }}</div> }</div>
            <span class="badge badge-sm" [class]="cls(p.state)">{{ ('pay.' + p.state) | t }}</span>
            @if (p.state === 'paid') { <a class="btn btn-xs btn-ghost" [href]="'/api/portal/orders/' + p.id + '/receipt'" [title]="'rcpt.download' | t">📄 PDF</a> }
            <a class="btn btn-xs" [class.btn-primary]="p.state === 'pending'" [routerLink]="['/pedido', p.id]">{{ (p.state === 'pending' ? 'pay.pay' : 'pay.open') | t }}</a>
          </div>
        } @empty { <div class="p-6 text-center opacity-60">{{ 'pay.none' | t }}</div> }
      </div>
      <a class="btn btn-primary btn-sm mt-3 me-2" [href]="shop">🛒 {{ 'pay.newBuy' | t }}</a>
      @if (s.me()?.bot_url) { <a class="btn btn-ghost btn-sm mt-3" [href]="s.me().bot_url" target="_blank" rel="noopener">🔄 {{ 'vpn.renew' | t }}</a> }
    } @else { <div class="skeleton h-40 w-full"></div> }`,
})
export class Payments implements OnInit {
  private api = inject(Api);
  s = inject(Session); i18n = inject(I18n);
  list = signal<any[] | null>(null); shop = shopUrl();
  cls = (st: string) => ({ paid: 'badge-success', verifying: 'badge-warning', pending: 'badge-ghost', rejected: 'badge-error', expired: 'badge-neutral' } as Record<string, string>)[st] || 'badge-ghost';
  async ngOnInit() { try { this.list.set((await this.api.get('/api/portal/status')).payments); } catch { this.list.set([]); } }
}
