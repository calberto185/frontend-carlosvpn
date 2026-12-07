import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Session } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';

// Verificación pública de comprobantes (mivpn…/verificar?c=CODIGO): ¿lo emitió el sistema?, ¿está vigente?,
// y si se elige el PDF, ¿es exactamente el archivo emitido? (la huella se calcula en el navegador: el archivo no se sube).
@Component({
  selector: 'p-verify',
  imports: [FormsModule, TPipe, LangPicker, RouterLink],
  template: `
    <div class="min-h-screen bg-base-200 pb-10">
      <header class="hero-bg text-white">
        <div class="max-w-2xl mx-auto px-4 py-3 flex items-center gap-2">
          <a routerLink="/" class="flex items-center gap-2 grow min-w-0">
            @if (s.info().logo_url) { <img [src]="s.info().logo_url" alt="" class="h-8 max-w-12 object-contain" /> } @else { <span class="text-2xl">🛡</span> }
            <span class="font-bold text-lg truncate">{{ s.info().brand || ('app.title' | t) }}</span></a>
          <p-lang class="text-white" />
        </div>
        <div class="max-w-2xl mx-auto px-4 pb-6 pt-2">
          <h1 class="text-2xl md:text-3xl font-extrabold">🔏 {{ 'rv.title' | t }}</h1>
          <p class="opacity-90 mt-1">{{ 'rv.subtitle' | t }}</p>
        </div>
      </header>
      <main class="max-w-2xl mx-auto px-4 -mt-3 space-y-4">
        <form class="card bg-base-100 shadow" (ngSubmit)="check()"><div class="card-body p-4 gap-3">
          <label class="form-control"><span class="label-text">{{ 'rv.code' | t }}</span>
            <input class="input input-bordered mono text-center text-xl tracking-widest uppercase" name="code" maxlength="11" placeholder="XXXXX-XXXXX" [(ngModel)]="code" autocomplete="off" /></label>
          <button class="btn btn-primary" [disabled]="busy() || code.replace('-', '').trim().length !== 10">{{ busy() ? '…' : ('rv.check' | t) }}</button>
        </div></form>

        @if (notFound()) { <div class="alert alert-error">❌ {{ 'rv.notFound' | t }}</div> }
        @if (r(); as x) {
          <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
            @if (x.valid) { <div class="alert alert-success"><span class="text-2xl">✅</span><div><b>{{ 'rv.valid' | t }}</b><div class="text-sm">{{ 'rv.validText' | t }} {{ x.issuer }}.</div></div></div> }
            @else if (!x.signature_ok) { <div class="alert alert-error"><span class="text-2xl">⛔</span><div><b>{{ 'rv.badSig' | t }}</b><div class="text-sm">{{ 'rv.badSigText' | t }}</div></div></div> }
            @else if (x.status === 'void') { <div class="alert alert-error"><span class="text-2xl">🚫</span><div><b>{{ 'rv.void' | t }}</b>@if (x.void_reason) { <div class="text-sm">{{ x.void_reason }}</div> }</div></div> }
            @else if (x.status === 'replaced') { <div class="alert alert-warning"><span class="text-2xl">♻️</span><div><b>{{ 'rv.replaced' | t }}</b><div class="text-sm">{{ 'rv.replacedBy' | t }} {{ x.replaced_by }}</div></div></div> }

            <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt class="opacity-60">{{ 'rv.number' | t }}</dt><dd class="font-semibold">{{ x.number }}</dd>
              <dt class="opacity-60">{{ 'rv.type' | t }}</dt><dd>{{ ('rv.kind.' + x.kind) | t }}</dd>
              <dt class="opacity-60">{{ 'rv.issued' | t }}</dt><dd>{{ i18n.date(x.issued_at) }}</dd>
              @if (x.summary.client) { <dt class="opacity-60">{{ 'rv.client' | t }}</dt><dd>{{ x.summary.client }}</dd> }
              @if (x.summary.concept) { <dt class="opacity-60">{{ 'rv.concept' | t }}</dt><dd>{{ x.summary.concept }}</dd> }
              <dt class="opacity-60">{{ 'rv.amount' | t }}</dt><dd class="font-semibold">{{ x.summary.amount }} {{ x.summary.currency }}</dd>
              @if (x.summary.method) { <dt class="opacity-60">{{ 'rv.method' | t }}</dt><dd>{{ x.summary.method }}</dd> }
              <dt class="opacity-60">{{ 'rv.date' | t }}</dt><dd>{{ x.kind === 'payment' ? i18n.date(x.summary.date) : x.summary.date }}</dd>
            </dl>

            <div class="divider my-0"></div>
            <div class="font-semibold text-sm">📄 {{ 'rv.fileTitle' | t }}</div>
            <p class="text-xs opacity-70">{{ 'rv.fileHint' | t }}</p>
            <input type="file" class="file-input file-input-bordered file-input-sm w-full" accept="application/pdf,.pdf" (change)="checkFile($event)" />
            @if (fileOk() === true) { <div class="alert alert-success text-sm">✅ {{ 'rv.fileOk' | t }}</div> }
            @if (fileOk() === false) { <div class="alert alert-error text-sm">⛔ {{ 'rv.fileBad' | t }}</div> }
            <details class="text-xs opacity-70"><summary class="cursor-pointer">{{ 'rv.tech' | t }}</summary>
              <div class="mt-2 space-y-1 mono">
                <div>{{ 'rv.key' | t }}: {{ x.key_id }} (Ed25519) · <a class="link" href="/api/portal/receipts/key" target="_blank" rel="noopener">{{ 'rv.publicKey' | t }}</a></div>
                <div>SHA-256 PDF: {{ x.pdf_sha256 }}</div>
              </div></details>
          </div></div>
        }
      </main>
    </div>`,
})
export class VerifyPage implements OnInit {
  private api = inject(Api); private route = inject(ActivatedRoute);
  s = inject(Session); i18n = inject(I18n);
  code = ''; busy = signal(false); r = signal<any>(null); notFound = signal(false); fileOk = signal<boolean | null>(null);
  ngOnInit() {
    const c = (this.route.snapshot.queryParamMap.get('c') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 11);
    if (c) { this.code = c; this.check(); }
  }
  async check() {
    this.busy.set(true); this.notFound.set(false); this.r.set(null); this.fileOk.set(null);
    const c = this.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    try { this.r.set(await this.api.get(`/api/portal/receipts/verify/${c}`)); } catch { this.notFound.set(true); } finally { this.busy.set(false); }
  }
  async checkFile(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f || !this.r()) return;
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer())), (b) => b.toString(16).padStart(2, '0')).join('');
    this.fileOk.set(hash === this.r().pdf_sha256);
  }
}
