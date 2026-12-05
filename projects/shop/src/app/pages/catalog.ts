import { Component, inject } from '@angular/core';
import { Shop } from '../core/shop';
import { I18n, TPipe } from '../core/i18n';
import { CountryPicker } from './country-picker';
import { PlanCard } from './plan-card';

// Portada: presentación, país (detectado, se puede cambiar), planes con precio local, formas de pago y cómo funciona.
@Component({
  selector: 's-catalog',
  imports: [TPipe, CountryPicker, PlanCard],
  template: `
    <section class="hero-bg text-white">
      <div class="max-w-6xl mx-auto px-4 pt-8 pb-12">
        <h1 class="text-3xl sm:text-5xl font-extrabold max-w-3xl">{{ 'hero.title' | t }}</h1>
        <p class="mt-3 text-lg opacity-90 max-w-2xl">{{ 'hero.subtitle' | t }}</p>
        <div class="mt-6">@if (shop.countries().length) { <s-country /> }</div>
      </div>
    </section>

    <section class="max-w-6xl mx-auto px-4 -mt-6 pb-10">
      @if (shop.loading()) { <div class="grid gap-4 md:grid-cols-3">@for (x of [1, 2, 3]; track x) { <div class="skeleton h-80"></div> }</div> }
      @else if (shop.error() && !shop.catalog()) {
        <div class="alert alert-error">{{ 'common.error' | t }} <button class="btn btn-sm" (click)="shop.init()">{{ 'common.retry' | t }}</button></div>
      } @else if (shop.catalog(); as c) {
        @if (c.plans.length) {
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">@for (p of c.plans; track p.id) { <s-plan-card [plan]="p" /> }</div>
        } @else { <div class="alert">{{ 'plans.none' | t }}</div> }
        @if (c.methods.length && shop.config()?.sections?.methods !== false) {
          <div class="mt-6 text-sm"><span class="opacity-70">{{ 'plan.payWith' | t: { country: c.country.name } }}:</span>
            @for (m of c.methods; track m.id) { <span class="badge badge-outline ms-1">{{ m.name }}</span> }</div>
        }
      }

      @if (shop.config()?.sections?.features !== false) {
      <div class="grid gap-4 md:grid-cols-4 mt-10">
        @for (f of feats; track f.k) { <div class="card bg-base-100"><div class="card-body p-4 flex-row items-center gap-3"><span class="text-2xl">{{ f.i }}</span><span class="text-sm">{{ f.k | t }}</span></div></div> }
      </div>
      }
      @if (shop.config()?.sections?.how !== false) {
      <h2 class="text-2xl mt-12 mb-4">{{ 'how.title' | t }}</h2>
      <ul class="steps steps-vertical md:steps-horizontal w-full">
        <li class="step step-primary">{{ 'how.1' | t }}</li><li class="step step-primary">{{ 'how.2' | t }}</li><li class="step step-primary">{{ 'how.3' | t }}</li>
      </ul>
      }
    </section>`,
})
export class Catalog {
  shop = inject(Shop); i18n = inject(I18n);
  feats = [{ i: '📱', k: 'feat.apps' }, { i: '⚡', k: 'feat.instant' }, { i: '💬', k: 'feat.support' }, { i: '🛡️', k: 'feat.private' }];
}
