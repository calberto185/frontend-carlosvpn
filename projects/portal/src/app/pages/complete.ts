import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Session } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';
import { Resend, resendError, waitUntil } from '../core/resend';

// Le faltan datos de contacto: hasta completarlos no puede usar nada más. Qué se exige lo decide el panel
// (Clientes → ⚙ Datos obligatorios): correo verificado + Telegram/WhatsApp según la regla (los dos, al menos uno,
// o al menos uno con la opción «No uso Telegram ni WhatsApp» = solo correo). Cada tarjeta trae `need`:
// required | one_of | optional. Telegram y WhatsApp se vinculan desde el bot (botón, o QR en la computadora) y
// la página avanza sola en cuanto el bot lo confirma.
@Component({
  selector: 'p-complete',
  imports: [FormsModule, TPipe, LangPicker, Resend],
  template: `
    <div class="min-h-screen flex flex-col items-center justify-center p-4 hero-bg">
      <div class="w-full max-w-md">
        <div class="flex justify-end mb-2"><p-lang class="text-white" /></div>
        <div class="card bg-base-100 shadow-2xl"><div class="card-body gap-3">
          <div class="text-center">
            <div class="text-3xl">📇</div>
            <h1 class="text-xl font-bold">{{ 'cc.title' | t }}</h1>
            <p class="text-sm opacity-70">{{ s.me()?.client?.name }} — {{ 'cc.tagline' | t }}</p>
          </div>
          @if (bonus()) { <div role="status" class="alert alert-info text-sm py-2">{{ tn('cc.bonus', bonus()) }}</div> }
          @if (error()) { <div role="alert" class="alert alert-error text-sm py-2">{{ error() }}</div> }
          @if (note()) { <div role="status" class="alert alert-success text-sm py-2">{{ note() }}</div> }

          @for (it of emailItems(); track it.k) {
            <div class="border rounded-box p-3" [class.border-success]="it.have" [class.border-base-300]="!it.have">
              <div class="flex items-center gap-2 font-semibold">
                <span>📧</span><span class="grow">{{ 'cc.email' | t }}</span>
                @if (it.have) { <span class="badge badge-success">✓ {{ it.value }}</span> } @else { <span class="badge badge-warning">{{ 'cc.required' | t }}</span> }
              </div>
              @if (!it.have) {
                @if (!codeSent()) {
                  <form class="flex gap-2 mt-2" (ngSubmit)="emailStart()">
                    <input class="input input-bordered input-sm grow" type="email" name="email" autocomplete="email" required maxlength="200" [placeholder]="'cc.emailPh' | t" [(ngModel)]="email" />
                    <button class="btn btn-primary btn-sm" [disabled]="busy() || !email">{{ it.method === 'code' ? ('cc.sendCode' | t) : ('cc.save' | t) }}</button>
                  </form>
                } @else {
                  <p class="text-xs opacity-70 mt-2">{{ 'cc.codeSent' | t }} <b>{{ email }}</b></p>
                  <form class="flex gap-2 mt-1" (ngSubmit)="emailVerify()">
                    <input class="input input-bordered input-sm grow mono tracking-widest" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" [(ngModel)]="code" />
                    <button class="btn btn-primary btn-sm" [disabled]="busy() || code.length !== 6">{{ 'cc.confirm' | t }}</button>
                  </form>
                  <p-resend [until]="until" [busy]="busy()" (go)="emailStart(true)" />
                  <button class="btn btn-link btn-xs px-0" (click)="codeSent.set(false); code = ''; note.set('')">✏️ {{ 'rs.changeEmail' | t }}</button>
                }
              }
            </div>
          }

          @if (msgItems().length) {
            <div class="text-sm font-semibold mt-1">{{ 'cc.msg.' + msgNeed() | t }}</div>
            @for (it of msgItems(); track it.k) {
              <div class="border rounded-box p-3" [class.border-success]="it.have" [class.border-base-300]="!it.have">
                <div class="flex items-center gap-2 font-semibold">
                  <span>{{ icon[it.k] }}</span><span class="grow">{{ 'cc.' + it.k | t }}</span>
                  @if (it.have) { <span class="badge badge-success">✓ {{ it.value }}</span> }
                  @else if (it.need === 'required') { <span class="badge badge-warning">{{ 'cc.required' | t }}</span> }
                  @else if (it.need === 'one_of') { <span class="badge badge-warning">{{ 'cc.oneOf' | t }}</span> }
                  @else { <span class="badge badge-ghost">{{ 'cc.optional' | t }}</span> }
                </div>
                @if (!it.have) {
                  @if (it.method === 'bot') {
                    <p class="text-xs opacity-70 mt-2">{{ (it.k === 'telegram' ? 'cc.tgHelp' : 'cc.waHelp') | t }}</p>
                    <a class="btn btn-sm w-full mt-1" [class.btn-info]="it.k === 'telegram'" [class.btn-success]="it.k === 'whatsapp'" [href]="it.link" target="_blank" rel="noopener">{{ icon[it.k] }} {{ (it.k === 'telegram' ? 'cc.tgBtn' : 'cc.waBtn') | t }}</a>
                    @if (it.qr) {
                      <div class="hidden md:flex items-center gap-3 mt-2">
                        <img [src]="it.qr" alt="QR" class="w-24 h-24 bg-white rounded p-1 shrink-0" />
                        <span class="text-xs opacity-70">📱 {{ 'cc.qr' | t }}</span>
                      </div>
                    }
                    @if (it.k === 'whatsapp' && it.code) { <p class="text-xs opacity-60 mt-1">{{ 'cc.waManual' | t }} <code class="mono">VINCULAR {{ it.code }}</code></p> }
                  } @else {
                    <form class="flex gap-2 mt-2" (ngSubmit)="waSave()">
                      <input class="input input-bordered input-sm grow" type="tel" name="wa" autocomplete="tel" required maxlength="20" placeholder="+51987654321" [(ngModel)]="wa" />
                      <button class="btn btn-primary btn-sm" [disabled]="busy() || !wa">{{ 'cc.save' | t }}</button>
                    </form>
                    <p class="text-xs opacity-60 mt-1">{{ 'cc.waFormat' | t }}</p>
                  }
                }
              </div>
            }
          }

          @if (st()?.email_only_allowed) {
            @if (!askNoMsg()) {
              <button type="button" class="btn btn-link btn-sm" (click)="askNoMsg.set(true)">{{ 'cc.noMsg' | t }}</button>
            } @else {
              <div class="border border-base-300 rounded-box p-3 text-sm">
                <p>📧 {{ 'cc.noMsgText' | t }}</p>
                @if (!emailOk()) { <p class="text-warning mt-1">{{ 'cc.noMsgNeedEmail' | t }}</p> }
                <div class="flex gap-2 mt-2 justify-end">
                  <button type="button" class="btn btn-ghost btn-sm" (click)="askNoMsg.set(false)">{{ 'cc.cancel' | t }}</button>
                  <button type="button" class="btn btn-primary btn-sm" [disabled]="busy() || !emailOk()" (click)="emailOnly()">{{ 'cc.noMsgOk' | t }}</button>
                </div>
              </div>
            }
          }

          <p class="text-xs opacity-60 text-center">{{ 'cc.why' | t }}</p>
          <button type="button" class="btn btn-ghost btn-sm" (click)="s.logout()">{{ 'acc.logout' | t }}</button>
        </div></div>
      </div>
    </div>`,
})
export class CompleteContacts implements OnInit, OnDestroy {
  private api = inject(Api); private router = inject(Router); private i18n = inject(I18n);
  s = inject(Session);
  st = signal<any>(null); busy = signal(false); error = signal(''); note = signal(''); codeSent = signal(false); askNoMsg = signal(false);
  email = ''; code = ''; wa = ''; until = 0;
  icon: Record<string, string> = { email: '📧', telegram: '✈️', whatsapp: '💬' };
  private timer: any = null;

  emailItems = () => (this.st()?.items || []).filter((i: any) => i.group === 'email');
  msgItems = () => (this.st()?.items || []).filter((i: any) => i.group === 'msg');
  emailOk = () => this.emailItems().every((i: any) => i.have);
  // Título de Telegram/WhatsApp: «los dos», «al menos uno» u «opcional».
  msgNeed = () => { const n = this.msgItems().map((i: any) => i.need); return n.includes('required') ? 'required' : n.includes('one_of') ? 'one_of' : 'optional'; };
  bonus = () => Number(this.st()?.bonus_days) || 0;
  tn = (k: string, n: number) => this.i18n.t(k).replace('{n}', String(n));

  ngOnInit() {
    this.load();
    // Telegram y WhatsApp se vinculan desde el bot: se revisa cada pocos segundos para avanzar solo.
    this.timer = setInterval(() => { if (!document.hidden) this.load(); }, 4000);
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); }
  async load() {
    try { await this.apply(await this.api.get('/api/portal/contacts')); } catch { /* reintento en la próxima vuelta */ }
  }
  private async apply(st: any) {
    // Las respuestas de POST no traen el QR: se conserva el de la última carga.
    const prev = new Map<string, any>((this.st()?.items || []).map((i: any) => [i.k, i]));
    for (const it of st.items || []) if (!it.qr && prev.get(it.k)?.link === it.link) it.qr = prev.get(it.k)?.qr;
    this.st.set(st);
    if (st.complete) {
      if (this.timer) clearInterval(this.timer);
      await this.s.load(); // contacts_complete = true
      this.router.navigateByUrl('/');
    }
  }
  private fail(e: any) {
    const rs = resendError(e, (k) => this.i18n.t(k));
    if (rs) { this.error.set(rs); this.until = waitUntil(e.body?.wait_s); return; }
    const k = `cc.err.${e?.body?.error || e?.code || 'generic'}`; const t = this.i18n.t(k);
    this.error.set(t !== k ? t : (e?.body?.message || this.i18n.t('cc.err.generic')));
  }
  async emailStart(again = false) {
    this.busy.set(true); this.error.set(''); this.note.set('');
    try {
      const r: any = await this.api.post('/api/portal/contacts/email', { email: this.email.trim() });
      if (r.saved) { await this.load(); return; }
      this.codeSent.set(true); this.until = waitUntil(r.wait_s);
      if (again && r.resent) { this.code = ''; this.note.set(this.i18n.t('rs.sent')); }
    } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async emailVerify() {
    this.busy.set(true); this.error.set(''); this.note.set('');
    const code = this.code.trim();
    try { const r = await this.api.post('/api/portal/contacts/email/verify', { code }); this.codeSent.set(false); this.code = ''; await this.apply(r); }
    catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async waSave() {
    this.busy.set(true); this.error.set('');
    try { await this.apply(await this.api.post('/api/portal/contacts/whatsapp', { whatsapp: this.wa.trim() })); } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async emailOnly() {
    this.busy.set(true); this.error.set('');
    try { await this.apply(await this.api.post('/api/portal/contacts/email-only', { on: true })); } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
}
