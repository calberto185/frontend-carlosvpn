import { Component, inject } from '@angular/core';
import { Shop } from '../core/shop';
import { TPipe } from '../core/i18n';

const flag = (cc: string) => (/^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '🌐');

// «Precios para: 🇵🇪 Perú ▾» (y el aviso si el país detectado no está a la venta).
@Component({
  selector: 's-country',
  imports: [TPipe],
  template: `
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-sm opacity-80">{{ 'country.label' | t }}</span>
      <select class="select select-bordered select-sm text-base-content" aria-label="Country" (change)="shop.setCountry($any($event.target).value)">
        @for (c of shop.countries(); track c.code) { <option [value]="c.code" [selected]="c.code === shop.country()">{{ flag(c.code) }} {{ c.name }}</option> }
      </select>
    </div>
    @if (shop.unavailable()) { <div class="alert alert-warning text-sm mt-2 py-2">{{ flag(shop.detected() || '') }} {{ 'country.unavailable' | t }}</div> }`,
})
export class CountryPicker { shop = inject(Shop); flag = flag; }
