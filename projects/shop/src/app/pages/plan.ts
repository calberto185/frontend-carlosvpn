import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';
import { Shop } from '../core/shop';
import { I18n, TPipe } from '../core/i18n';
import { CountryPicker } from './country-picker';

// Detalle de un plan (enlace que se puede compartir: /plan/<id>).
@Component({
  selector: 's-plan',
  imports: [RouterLink, TPipe, CountryPicker],
  template: `
    <div class="max-w-3xl mx-auto px-4 py-6">
      <a routerLink="/" class="btn btn-ghost btn-sm mb-3">{{ 'plan.back' | t }}</a>
      <div class="mb-4"><s-country /></div>
      @if (shop.loading()) { <div class="skeleton h-96"></div> }
      @else if (plan(); as p) {
        <div class="card bg-base-100 shadow-xl"><div class="card-body gap-4">
          <div class="flex flex-wrap items-start gap-2">
            <h1 class="text-3xl font-bold grow">{{ p.name }}</h1>
            @if (p.badge) { <span class="badge badge-accent">{{ p.badge }}</span> } @else if (p.main) { <span class="badge badge-primary">{{ 'plan.popular' | t }}</span> }
          </div>
          <div>
            <div class="text-4xl font-extrabold">{{ i18n.money(p.price.amount, p.price.currency) }}</div>
            <div class="opacity-70">{{ shop.dur(p.duration_days) }}@if (shop.perMonth(p); as m) { · {{ 'plan.perMonth' | t: { price: m } }} }</div>
          </div>
          @if (p.description) { <p>{{ p.description }}</p> }
          <div>
            <h2 class="font-semibold mb-2">{{ 'plan.includes' | t }}</h2>
            <ul class="space-y-1">
              <li>✅ {{ p.hwid_limit ? ('plan.devices' | t: { n: p.hwid_limit }) : ('plan.devicesUnl' | t) }}</li>
              <li>✅ {{ p.traffic.mode === 'unlimited' ? ('plan.trafficUnl' | t) : ('plan.trafficGb' | t: { n: p.traffic.gb || 0 }) }}</li>
              @for (f of p.features; track $index) { <li>✅ {{ f }}</li> }
              <li>✅ {{ 'feat.apps' | t }}</li><li>✅ {{ 'feat.instant' | t }}</li><li>✅ {{ 'feat.support' | t }}</li>
            </ul>
          </div>
          @if (shop.catalog()?.methods?.length && shop.config()?.sections?.methods !== false) {
            <div class="text-sm"><span class="opacity-70">{{ 'plan.payWith' | t: { country: shop.catalog()!.country.name } }}:</span>
              @for (m of shop.catalog()!.methods; track m.id) { <span class="badge badge-outline ms-1">{{ m.name }}</span> }</div>
          }
          <div class="card-actions justify-end">
            @if (inCart()) { <a class="btn btn-success" routerLink="/carrito">{{ 'plan.inCart' | t }}</a> }
            @else { <button class="btn btn-primary btn-wide" (click)="add(p)">{{ 'plan.add' | t }}</button> }
          </div>
        </div></div>
      } @else { <div class="alert alert-warning">{{ 'plan.notFound' | t }}</div> }
    </div>`,
})
export class PlanDetail {
  shop = inject(Shop); i18n = inject(I18n); private router = inject(Router);
  private id = toSignal(inject(ActivatedRoute).paramMap.pipe(map((m) => m.get('id') || '')), { initialValue: '' });
  plan = computed(() => this.shop.catalog()?.plans.find((p) => p.id === this.id()) || null);
  inCart = () => this.shop.cart()?.plan_id === this.id() && this.shop.cart()?.country === this.shop.country();
  constructor() { this.shop.init(); }
  add(p: any) { this.shop.add(p); this.router.navigateByUrl('/carrito'); }
}
