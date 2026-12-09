import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api } from '../core/api';
import { Session } from '../core/session';
import { I18n, LangPicker, TPipe } from '../core/i18n';

// Le faltan datos de contacto (correo, Telegram o WhatsApp): hasta completarlos no puede usar nada más.
// Correo: código al correo. Telegram y WhatsApp: botón que abre el bot y lo vincula solo (aquí se ve al momento).
@Component({
  selector: 'p-complete',
  imports: [FormsModule, TPipe, LangPicker],
  template: `
    <div class="min-h-screen flex flex-col items-center justify-center p-4 hero-bg">
      <div class="w-full max-w-md">
        <div class="flex justify-end mb-2"><p-lang class="text-white" /></div>
        <div class="card bg-base-100 shadow-2xl"><div class="card-body gap-3">
          <div class="text-center">
            <div class="text-3xl">📇</div>
            <h1 class="text-xl font-bold">{{ 'cc.title' | t }}</h1>
            <p class="text-sm opacity-70">{{ s.me()?.client?.name }} — {{ 'cc.subtitle' | t }}</p>
          </div>
          @if (error()) { <div role="alert" class="alert alert-error text-sm py-2">{{ error() }}</div> }
          @for (it of items(); track it.k) {
            <div class="border rounded-box p-3" [class.border-success]="it.have" [class.border-base-300]="!it.have">
              <div class="flex items-center gap-2 font-semibold">
                <span>{{ icon[it.k] }}</span><span class="grow">{{ 'cc.' + it.k | t }}</span>
                @if (it.have) { <span class="badge badge-success">✓ {{ it.value }}</span> } @else { <span class="badge badge-warning">{{ 'cc.required' | t }}</span> }
              </div>
              @if (!it.have) {
                @switch (it.k) {
                  @case ('email') {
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
                      <button class="btn btn-link btn-xs px-0" (click)="codeSent.set(false); code = ''">{{ 'cc.changeEmail' | t }}</button>
                    }
                  }
                  @case ('telegram') {
                    <p class="text-xs opacity-70 mt-2">{{ 'cc.tgHelp' | t }}</p>
                    <a class="btn btn-info btn-sm w-full mt-1" [href]="it.link" target="_blank" rel="noopener">✈️ {{ 'cc.tgBtn' | t }}</a>
                  }
                  @case ('whatsapp') {
                    @if (it.method === 'bot') {
                      <p class="text-xs opacity-70 mt-2">{{ 'cc.waHelp' | t }}</p>
                      <a class="btn btn-success btn-sm w-full mt-1" [href]="it.link" target="_blank" rel="noopener">💬 {{ 'cc.waBtn' | t }}</a>
                      <p class="text-xs opacity-60 mt-1">{{ 'cc.waManual' | t }} <code class="mono">VINCULAR {{ it.code }}</code></p>
                    } @else {
                      <form class="flex gap-2 mt-2" (ngSubmit)="waSave()">
                        <input class="input input-bordered input-sm grow" type="tel" name="wa" autocomplete="tel" required maxlength="20" placeholder="+51987654321" [(ngModel)]="wa" />
                        <button class="btn btn-primary btn-sm" [disabled]="busy() || !wa">{{ 'cc.save' | t }}</button>
                      </form>
                      <p class="text-xs opacity-60 mt-1">{{ 'cc.waFormat' | t }}</p>
                    }
                  }
                }
              }
            </div>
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
  items = signal<any[]>([]); busy = signal(false); error = signal(''); codeSent = signal(false);
  email = ''; code = ''; wa = '';
  icon: Record<string, string> = { email: '📧', telegram: '✈️', whatsapp: '💬' };
  private timer: any = null;

  ngOnInit() {
    this.load();
    // Telegram y WhatsApp se vinculan desde el bot: se revisa cada pocos segundos para avanzar solo.
    this.timer = setInterval(() => { if (!document.hidden) this.load(); }, 4000);
  }
  ngOnDestroy() { if (this.timer) clearInterval(this.timer); }
  async load() {
    try { this.apply(await this.api.get('/api/portal/contacts')); } catch { /* reintento en la próxima vuelta */ }
  }
  private async apply(st: any) {
    this.items.set(st.items || []);
    if (st.complete) {
      if (this.timer) clearInterval(this.timer);
      await this.s.load(); // contacts_complete = true
      this.router.navigateByUrl('/');
    }
  }
  private fail(e: any) {
    const k = `cc.err.${e?.body?.error || e?.code || 'generic'}`; const t = this.i18n.t(k);
    this.error.set(t !== k ? t : (e?.body?.message || this.i18n.t('cc.err.generic')));
  }
  async emailStart() {
    this.busy.set(true); this.error.set('');
    try {
      const r: any = await this.api.post('/api/portal/contacts/email', { email: this.email.trim() });
      if (r.saved) await this.load(); else this.codeSent.set(true);
    } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async emailVerify() {
    this.busy.set(true); this.error.set('');
    const code = this.code.trim();
    try { const r = await this.api.post('/api/portal/contacts/email/verify', { code }); this.codeSent.set(false); this.code = ''; await this.apply(r); }
    catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
  async waSave() {
    this.busy.set(true); this.error.set('');
    try { await this.apply(await this.api.post('/api/portal/contacts/whatsapp', { whatsapp: this.wa.trim() })); } catch (e) { this.fail(e); } finally { this.busy.set(false); }
  }
}
