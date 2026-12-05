import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Plan, Shop } from '../core/shop';
import { I18n, TPipe } from '../core/i18n';

// Tarjeta de un plan: precio local, duración, dispositivos, tráfico y botones (detalle / carrito).
@Component({
  selector: 's-plan-card',
  imports: [RouterLink, TPipe],
  template: `
    @let p = plan();
    <div class="card bg-base-100 shadow-lg h-full border-2" [class.border-primary]="p.main" [class.border-transparent]="!p.main">
      <div class="card-body gap-3">
        <div class="flex items-start gap-2">
          <h3 class="card-title grow">{{ p.name }}</h3>
          @if (p.badge) { <span class="badge badge-accent">{{ p.badge }}</span> } @else if (p.main) { <span class="badge badge-primary">{{ 'plan.popular' | t }}</span> }
        </div>
        <div>
          <div class="text-3xl font-extrabold">{{ i18n.money(p.price.amount, p.price.currency) }}</div>
          <div class="text-sm opacity-70">{{ shop.dur(p.duration_days) }}@if (shop.perMonth(p); as m) { · {{ 'plan.perMonth' | t: { price: m } }} }</div>
        </div>
        @if (p.description) { <p class="text-sm opacity-80">{{ p.description }}</p> }
        <ul class="text-sm space-y-1 grow">
          <li>✅ {{ p.hwid_limit ? ('plan.devices' | t: { n: p.hwid_limit }) : ('plan.devicesUnl' | t) }}</li>
          <li>✅ {{ p.traffic.mode === 'unlimited' ? ('plan.trafficUnl' | t) : ('plan.trafficGb' | t: { n: p.traffic.gb || 0 }) }}</li>
          @for (f of p.features.slice(0, 4); track $index) { <li>✅ {{ f }}</li> }
        </ul>
        <div class="card-actions">
          <a class="btn btn-ghost btn-sm" [routerLink]="['/plan', p.id]">{{ 'plan.details' | t }}</a>
          <span class="grow"></span>
          @if (inCart()) { <a class="btn btn-success btn-sm" routerLink="/carrito">{{ 'plan.inCart' | t }}</a> }
          @else { <button class="btn btn-primary btn-sm" (click)="add()">{{ 'plan.add' | t }}</button> }
        </div>
      </div>
    </div>`,
})
export class PlanCard {
  plan = input.required<Plan>();
  shop = inject(Shop); i18n = inject(I18n);
  inCart = () => this.shop.cart()?.plan_id === this.plan().id && this.shop.cart()?.country === this.shop.country();
  add() { this.shop.add(this.plan()); }
}
