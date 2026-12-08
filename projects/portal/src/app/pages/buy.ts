import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Api, ApiError } from '../core/api';
import { Session, shopUrl } from '../core/session';
import { I18n, TPipe } from '../core/i18n';

// Confirmar compra (/comprar?plan=&country=, viene del carrito de la tienda): para qué es (nueva o renovar una suya)
// y con qué paga. Crea la orden y lleva a /pedido/<id> para pagar y subir el comprobante.
@Component({
  selector: 'p-buy',
  imports: [FormsModule, TPipe],
  template: `
    <h1 class="text-2xl mb-3">🛒 {{ 'buy.title' | t }}</h1>
    @if (error()) { <div role="alert" class="alert alert-error text-sm mb-3">{{ error() }}</div> }
    @if (loading()) { <div class="skeleton h-72 w-full"></div> }
    @else if (plan(); as p) {
      <div class="card bg-base-100 shadow"><div class="card-body gap-4">
        <div class="flex items-start gap-3">
          <div class="grow"><div class="text-xs opacity-60">{{ 'buy.plan' | t }}</div><div class="text-xl font-semibold">{{ p.name }}</div>
            <div class="text-sm opacity-70">{{ 'buy.country' | t }}: {{ cat()?.country?.name }}</div></div>
          <div class="text-2xl font-bold">{{ money(p.price.amount, p.price.currency) }}</div>
        </div>
        <a class="link link-hover text-sm w-fit" [href]="shop">{{ 'buy.change' | t }}</a>

        @if (subs().length) {
          <div><div class="font-semibold mb-2">{{ 'buy.forWhat' | t }}</div>
            <label class="flex gap-2 items-center mb-1"><input type="radio" class="radio radio-sm" name="for" value="" [(ngModel)]="forSub" /> {{ 'buy.new' | t }}</label>
            @for (s of subs(); track s.id) {
              <label class="flex gap-2 items-center mb-1"><input type="radio" class="radio radio-sm" name="for" [value]="s.id" [(ngModel)]="forSub" /> {{ i18n.t('buy.keep').replace('{label}', s.label || s.plan_name || s.id.slice(0, 6)) }}
                <span class="text-xs opacity-60">({{ i18n.day(s.expires_at) }})</span></label>
            }
            @if (forSub) { <p class="text-xs opacity-70">{{ 'buy.keepHint' | t }}</p> }
          </div>
        }

        <div><div class="font-semibold mb-2">{{ 'buy.method' | t }}</div>
          @for (m of cat()?.methods || []; track m.id) {
            <label class="flex gap-3 items-center p-3 rounded-box border border-base-300 mb-2 cursor-pointer" [class.border-primary]="method === m.id">
              <input type="radio" class="radio radio-primary radio-sm" name="method" [value]="m.id" [(ngModel)]="method" />
              <span class="grow">{{ m.name }}</span>@if (m.automatic) { <span class="badge badge-sm badge-info">{{ 'buy.auto' | t }}</span> }
            </label>
          } @empty { <div class="alert alert-warning text-sm">{{ 'buy.noMethods' | t }}</div> }
        </div>
        <div><div class="font-semibold mb-2">🎟️ {{ 'buy.coupon' | t }}</div>
          <div class="join w-full max-w-sm"><input class="input input-bordered input-sm join-item grow uppercase" maxlength="24" [(ngModel)]="couponCode" [placeholder]="'buy.couponPh' | t" (keyup.enter)="checkCoupon()" />
            <button type="button" class="btn btn-sm join-item" [disabled]="!couponCode.trim()" (click)="checkCoupon()">{{ 'buy.apply' | t }}</button></div>
          @if (coupon(); as c) { <div class="text-sm text-success mt-1">✅ {{ c.code }}: −{{ c.kind === 'percent' ? c.value + '%' : money(c.value, c.currency) }}</div> }
          @if (couponErr()) { <div class="text-sm text-error mt-1">{{ couponErr() }}</div> }
          <p class="text-xs opacity-60 mt-1">{{ 'buy.couponAuto' | t }}</p>
        </div>
        <button class="btn btn-primary" [disabled]="busy() || !method" (click)="confirm()">{{ busy() ? '…' : ('buy.confirm' | t) }}</button>
      </div></div>
    } @else {
      <div class="alert alert-warning">{{ 'buy.unavailable' | t }} <a class="btn btn-sm" [href]="shop">{{ 'buy.change' | t }}</a></div>
    }`,
})
export class Buy implements OnInit {
  private api = inject(Api); private route = inject(ActivatedRoute); private router = inject(Router);
  s = inject(Session); i18n = inject(I18n);
  shop = shopUrl();
  loading = signal(true); busy = signal(false); error = signal('');
  cat = signal<any>(null); subs = signal<any[]>([]);
  private planId = ''; method = ''; forSub = '';
  couponCode = ''; coupon = signal<any>(null); couponErr = signal('');
  async checkCoupon() {
    this.couponErr.set(''); this.coupon.set(null);
    try { this.coupon.set(await this.api.post('/api/portal/coupon/check', { code: this.couponCode.trim(), plan_id: this.planId, renew_mode: this.forSub ? 'keep' : 'new' })); }
    catch (e) { this.couponErr.set((e as ApiError).body?.message || this.i18n.t('common.error')); }
  }
  plan = computed(() => this.cat()?.plans?.find((p: any) => p.id === this.planId) || null);
  money = (n: number, c: string) => { try { return new Intl.NumberFormat(this.i18n.lang(), { style: 'currency', currency: c }).format(n); } catch { return `${n} ${c}`; } };

  async ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    this.planId = q.get('plan') || '';
    const country = (q.get('country') || this.s.me()?.client?.country || '').toUpperCase();
    try {
      const [cat, st] = await Promise.all([this.api.get('/api/portal/shop/catalog', { country }), this.api.get('/api/portal/status')]);
      this.cat.set(cat);
      this.subs.set((st.subscriptions || []).filter((x: any) => x.status !== 'revoked'));
      // Desde el aviso de vencimiento (?renew=<id>): ya marca «sumar días a esta suscripción».
      const renew = q.get('renew'); if (renew && this.subs().some((x: any) => x.id === renew)) this.forSub = renew;
      const ms = cat.methods || [];
      if (ms.length === 1) this.method = ms[0].id;
      // Llegó con un código de referido y aún no compró: se asocia (el descuento sale solo en la orden).
      try { const ref = localStorage.getItem('cvpn_ref'); if (ref) { await this.api.post('/api/portal/referral/attach', { code: ref }).catch(() => null); localStorage.removeItem('cvpn_ref'); } } catch { /* */ }
    } catch { this.cat.set(null); }
    finally { this.loading.set(false); }
  }
  async confirm() {
    this.busy.set(true); this.error.set('');
    try {
      const r = await this.api.post('/api/portal/orders', { plan_id: this.planId, country: this.cat().country.code, method_id: this.method, renew_mode: this.forSub ? 'keep' : 'new', subscription_id: this.forSub || undefined, coupon: this.coupon()?.code || (this.couponCode.trim() || undefined) });
      this.router.navigate(['/pedido', r.order.id]);
    } catch (e) {
      const x = e as ApiError;
      this.error.set(x.code === 'rate_limited' ? this.i18n.t('common.rateLimited') : x.body?.message || this.i18n.t('common.error'));
    } finally { this.busy.set(false); }
  }
}
