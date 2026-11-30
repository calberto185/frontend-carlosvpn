import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-dashboard',
  imports: [TPipe],
  template: `
    <h1 class="text-2xl mb-4">{{ 'dash.title' | t }}</h1>
    <div class="grid gap-4 grid-cols-2 lg:grid-cols-4">
      @for (s of stats(); track s.label) {
        <div class="stat bg-base-100 rounded-box shadow"><div class="stat-title">{{ s.label | t }}</div><div class="stat-value text-3xl" [class]="s.cls">{{ s.value }}</div></div>
      }
    </div>`,
})
export class Dashboard implements OnInit {
  private api = inject(Api); private auth = inject(Auth); private act = inject(Act);
  stats = signal<{ label: string; value: number; cls?: string }[]>([]);
  async ngOnInit() {
    const out: { label: string; value: number; cls?: string }[] = [];
    // Solo se piden los datos que el rol puede ver; el resumen se calcula con las listas.
    if (this.auth.can('clients')) {
      const r = await this.act.run(() => this.api.get('/api/clients'));
      if (r) { out.push({ label: 'dash.clients', value: r.clients.length }, { label: 'dash.leads', value: r.clients.filter((c: any) => c.pipeline_stage === 'lead').length }); }
    }
    if (this.auth.can('subscriptions')) {
      const r = await this.act.run(() => this.api.get('/api/subscriptions'));
      if (r) {
        const now = Date.now(), week = now + 7 * 864e5;
        const subs: any[] = r.subscriptions, exp = (s: any) => new Date(s.expires_at).getTime();
        out.push(
          { label: 'dash.activeSubs', value: subs.filter((s) => s.status === 'active' && exp(s) > now).length, cls: 'text-success' },
          { label: 'dash.suspendedSubs', value: subs.filter((s) => s.status === 'suspended').length, cls: 'text-warning' },
          { label: 'dash.expiring', value: subs.filter((s) => s.status === 'active' && exp(s) > now && exp(s) < week).length, cls: 'text-warning' },
          { label: 'dash.expired', value: subs.filter((s) => exp(s) <= now).length, cls: 'text-error' });
      }
    }
    if (this.auth.can('payments')) {
      const r = await this.act.run(() => this.api.get('/api/payments', { state: 'verifying', limit: '500' }));
      if (r) out.push({ label: 'dash.toVerify', value: r.payments.length, cls: r.payments.length ? 'text-warning' : '' });
    }
    if (this.auth.can('settings/servers')) {
      const r = await this.act.run(() => this.api.get('/api/panels'));
      if (r) out.push({ label: 'dash.panels', value: r.panels.length });
    }
    this.stats.set(out);
  }
}
