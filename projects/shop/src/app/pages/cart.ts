import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Shop } from '../core/shop';
import { I18n, TPipe } from '../core/i18n';

// Carrito: el plan elegido, su país y precio; «Continuar al pago» lleva al área de clientes (entrar o crear cuenta y pagar).
@Component({
  selector: 's-cart',
  imports: [RouterLink, TPipe],
  template: `
    <div class="max-w-2xl mx-auto px-4 py-8">
      <h1 class="text-3xl font-bold mb-4">🛒 {{ 'cart.title' | t }}</h1>
      @if (shop.cart(); as it) {
        <div class="card bg-base-100 shadow-xl"><div class="card-body gap-4">
          <div class="flex items-start gap-3">
            <div class="grow">
              <div class="text-xl font-semibold">{{ it.name }}</div>
              <div class="text-sm opacity-70">{{ shop.dur(it.duration_days) }} · {{ 'cart.country' | t }}: {{ shop.countryName(it.country) }}</div>
            </div>
            <div class="text-xl font-bold">{{ i18n.money(it.price.amount, it.price.currency) }}</div>
          </div>
          <div class="flex gap-2">
            <a class="btn btn-ghost btn-sm" [routerLink]="['/plan', it.plan_id]">{{ 'plan.details' | t }}</a>
            <button class="btn btn-ghost btn-sm text-error" (click)="shop.setCart(null)">{{ 'cart.remove' | t }}</button>
          </div>
          <div class="divider my-0"></div>
          <div class="flex items-center text-lg"><span class="grow">{{ 'cart.total' | t }}</span><b>{{ i18n.money(it.price.amount, it.price.currency) }}</b></div>
          <p class="text-sm opacity-70">{{ 'cart.note' | t }}</p>
          <a class="btn btn-primary btn-lg" [href]="shop.checkoutUrl()" [class.btn-disabled]="!shop.checkoutUrl()">{{ 'cart.checkout' | t }} →</a>
          <p class="text-xs opacity-60">{{ 'cart.oneItem' | t }}</p>
        </div></div>
      } @else {
        <div class="card bg-base-100"><div class="card-body items-center text-center">
          <p class="opacity-70">{{ 'cart.empty' | t }}</p>
          <a class="btn btn-primary" routerLink="/">{{ 'cart.browse' | t }}</a>
        </div></div>
      }
    </div>`,
})
export class CartPage { shop = inject(Shop); i18n = inject(I18n); constructor() { this.shop.init(); } }
