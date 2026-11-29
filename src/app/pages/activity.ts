import { Component, OnInit, inject, signal } from '@angular/core';
import { Api } from '../core/api';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

@Component({
  selector: 'app-activity',
  imports: [TPipe],
  template: `
    <div class="flex items-center gap-2 mb-4"><h1 class="text-2xl grow">{{ 'activity.title' | t }}</h1><button class="btn btn-sm" (click)="load()">{{ 'common.refresh' | t }}</button></div>
    <div class="overflow-x-auto bg-base-100 rounded-box shadow">
      <table class="table table-sm">
        <thead><tr><th>{{ 'activity.when' | t }}</th><th>{{ 'activity.action' | t }}</th><th>{{ 'activity.who' | t }}</th><th>{{ 'activity.target' | t }}</th><th>IP</th></tr></thead>
        <tbody>
          @for (e of list(); track $index) {
            <tr><td class="whitespace-nowrap">{{ i18n.date(e.at) }}</td>
              <td><span class="badge" [class]="e.action === 'login_failed' ? 'badge-error' : 'badge-ghost'">{{ e.action }}</span></td>
              <td class="text-xs">{{ e.actor_role || '—' }}<div class="opacity-50 mono">{{ (e.actor_id || '').slice(0, 8) }}</div></td>
              <td class="text-xs mono">{{ (e.target || '').slice(0, 12) }}</td><td class="text-xs">{{ e.ip }}</td></tr>
          } @empty { <tr><td colspan="5" class="text-center opacity-60 py-6">{{ 'common.empty' | t }}</td></tr> }
        </tbody>
      </table>
    </div>`,
})
export class Activity implements OnInit {
  private api = inject(Api); private act = inject(Act);
  i18n = inject(I18n); list = signal<any[]>([]);
  ngOnInit() { this.load(); }
  async load() { const r = await this.act.run(() => this.api.get('/api/audit')); if (r) this.list.set(r.entries); }
}
