import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api } from '../core/api';
import { Auth } from '../core/auth';
import { Act } from '../shared/act';
import { I18n, TPipe } from '../i18n/i18n';

type Tab = 'summary' | 'ledger' | 'recurring' | 'accounts' | 'settings';
const TYPE_BADGE: Record<string, string> = { income: 'badge-success', expense: 'badge-error', refund: 'badge-warning', transfer: 'badge-info' };
const KINDS = ['bank', 'wallet', 'crypto', 'cash', 'gateway', 'other'];
const day = (d: Date) => new Date(d.getTime() - 5 * 3600e3).toISOString().slice(0, 10); // hora de Lima, como el backend

// Panel → Finanzas: ventas (de los pagos confirmados), egresos, reembolsos y traspasos con trazabilidad completa,
// consolidado en la moneda base con el tipo de cambio de cada fecha; cuentas, gastos fijos y comisiones.
@Component({
  selector: 'app-finance',
  imports: [FormsModule, TPipe, RouterLink],
  template: `
    <div class="flex flex-wrap items-center gap-2 mb-3">
      <h1 class="text-2xl grow">💰 {{ 'fin.title' | t }}</h1>
      @if (tab() === 'summary' || tab() === 'ledger') {
        <select class="select select-bordered select-sm" [ngModel]="period()" (ngModelChange)="setPeriod($event)">
          @for (p of periods; track p) { <option [value]="p">{{ 'fin.p.' + p | t }}</option> }
        </select>
        @if (period() === 'custom') {
          <input type="date" class="input input-bordered input-sm" [(ngModel)]="from" (change)="reload()" />
          <input type="date" class="input input-bordered input-sm" [(ngModel)]="to" (change)="reload()" />
        }
      }
      @if (canCreate) { <button class="btn btn-primary btn-sm" (click)="newEntry('expense')">+ {{ 'fin.newEntry' | t }}</button> }
    </div>
    <div role="tablist" class="tabs tabs-bordered mb-4 overflow-x-auto">
      @for (x of tabs; track x) { <a role="tab" class="tab whitespace-nowrap" [class.tab-active]="tab() === x" (click)="go(x)">{{ 'fin.tab.' + x | t }}</a> }
    </div>

    @if (sum(); as s) { @if (s.missing_rates?.length && tab() !== 'settings') {
      <div role="alert" class="alert alert-warning mb-4 text-sm">
        <span>⚠️ {{ 'fin.missingRates' | t }} <b>{{ s.missing_rates.join(', ') }}</b></span>
        @if (canEdit) { <button class="btn btn-sm" (click)="refreshRates()">{{ 'fin.refreshRates' | t }}</button> }
        <button class="btn btn-sm btn-ghost" (click)="go('settings')">{{ 'fin.tab.settings' | t }}</button>
      </div>
    } }

    <!-- ===== Resumen ===== -->
    @if (tab() === 'summary') { @if (sum(); as s) {
      <div class="grid gap-3 grid-cols-2 md:grid-cols-4 mb-4">
        @for (k of kpiCards(); track k.key) {
          <div class="card bg-base-100 shadow"><div class="card-body p-3 gap-0">
            <div class="text-xs opacity-70">{{ 'fin.k.' + k.key | t }}</div>
            <div class="text-xl font-semibold" [class.text-success]="k.tone === 'good'" [class.text-error]="k.tone === 'bad'">{{ k.value }}</div>
            @if (k.sub) { <div class="text-xs opacity-60">{{ k.sub }}</div> }
          </div></div>
        }
      </div>
      <div class="grid gap-4 xl:grid-cols-3 mb-4">
        <div class="card bg-base-100 shadow xl:col-span-2"><div class="card-body p-4">
          <div class="flex items-center gap-3 mb-2"><div class="font-semibold grow">{{ 'fin.series' | t }} ({{ s.base }})</div>
            <span class="flex items-center gap-1 text-xs"><span class="inline-block w-3 h-3 rounded bg-success"></span>{{ 'fin.k.income' | t }}</span>
            <span class="flex items-center gap-1 text-xs"><span class="inline-block w-3 h-3 rounded bg-error"></span>{{ 'fin.k.expenses' | t }}</span></div>
          <div class="flex items-end gap-1 h-48">
            @for (m of s.series; track m.month) {
              <div class="flex-1 flex flex-col items-center gap-1 h-full justify-end" [title]="m.month + ' · ' + money(m.income) + ' / ' + money(m.expense) + ' · ' + ('fin.k.net' | t) + ' ' + money(m.net)">
                <div class="w-full flex items-end gap-0.5 grow">
                  <div class="flex-1 bg-success rounded-t" [style.height.%]="pct(m.income)"></div>
                  <div class="flex-1 bg-error rounded-t" [style.height.%]="pct(m.expense)"></div>
                </div>
                <div class="text-[10px] opacity-60">{{ m.month.slice(2) }}</div>
              </div>
            }
          </div>
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
          <div class="flex items-center"><div class="font-semibold grow">{{ 'fin.balances' | t }}</div><button class="btn btn-xs btn-ghost" (click)="go('accounts')">{{ 'fin.tab.accounts' | t }} →</button></div>
          @for (b of s.balances; track b.id) { @if (b.active !== false) {
            <div class="flex text-sm gap-2"><span class="grow">{{ b.name }} <span class="opacity-50 text-xs">{{ 'fin.kind.' + b.kind | t }}</span>@if (b.incomplete) { <span class="text-warning" [title]="'fin.incomplete' | t">⚠️</span> }</span>
              <span class="font-mono" [class.text-error]="b.balance < 0">{{ fmt(b.balance, b.currency) }}</span></div>
          } } @empty { <div class="text-sm opacity-60">{{ 'fin.noAccounts' | t }}</div> }
          <div class="divider my-1"></div>
          <div class="font-semibold">{{ 'fin.byCurrency' | t }}</div>
          <table class="table table-xs"><thead><tr><th></th><th class="text-right">{{ 'fin.k.income' | t }}</th><th class="text-right">{{ 'fin.k.expenses' | t }}</th><th class="text-right">{{ 'fin.k.fees' | t }}</th></tr></thead><tbody>
            @for (c of curRows(); track c.cur) { <tr><td>{{ c.cur }}</td><td class="text-right font-mono">{{ num(c.income) }}</td><td class="text-right font-mono">{{ num(c.expense + c.refund) }}</td><td class="text-right font-mono">{{ num(c.fees) }}</td></tr> }
          </tbody></table>
        </div></div>
      </div>
      <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        @for (g of groups; track g) {
          <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-2">
            <div class="font-semibold">{{ 'fin.g.' + g | t }}</div>
            @for (x of s.breakdown[g]; track x.key) {
              <div class="text-sm">
                <div class="flex gap-2"><span class="grow truncate">{{ glabel(g, x) }}</span><span class="opacity-60 text-xs">{{ x.count }}×</span><span class="font-mono">{{ money(x.base) }}</span></div>
                <progress class="progress h-1.5" [class.progress-error]="g === 'expenses_by_category'" [class.progress-success]="g !== 'expenses_by_category'" [value]="x.base" [max]="gmax(s.breakdown[g])"></progress>
              </div>
            } @empty { <div class="text-sm opacity-60">{{ 'fin.none' | t }}</div> }
          </div></div>
        }
      </div>
    } }

    <!-- ===== Movimientos ===== -->
    @if (tab() === 'ledger') {
      <div class="flex flex-wrap gap-2 mb-3">
        <input class="input input-bordered input-sm w-56" [placeholder]="'fin.search' | t" [(ngModel)]="fq" (keyup.enter)="loadLedger()" />
        <select class="select select-bordered select-sm" [(ngModel)]="ftype" (change)="fcat = ''; loadLedger()"><option value="">{{ 'fin.allTypes' | t }}</option>@for (x of types; track x) { <option [value]="x">{{ 'fin.type.' + x | t }}</option> }</select>
        <select class="select select-bordered select-sm" [(ngModel)]="fcat" (change)="loadLedger()"><option value="">{{ 'fin.allCats' | t }}</option>@for (c of filterCats(); track c) { <option [value]="c">{{ 'fin.cat.' + c | t }}</option> }</select>
        <select class="select select-bordered select-sm" [(ngModel)]="facc" (change)="loadLedger()"><option value="">{{ 'fin.allAccounts' | t }}</option>@for (a of accounts(); track a.id) { <option [value]="a.id">{{ a.name }}</option> }</select>
        <select class="select select-bordered select-sm" [(ngModel)]="fcur" (change)="loadLedger()"><option value="">{{ 'fin.allCurrencies' | t }}</option>@for (c of currencies(); track c) { <option [value]="c">{{ c }}</option> }</select>
        <label class="label cursor-pointer gap-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="fvoid" (change)="loadLedger()" /><span class="label-text">{{ 'fin.showVoid' | t }}</span></label>
        <span class="grow"></span>
        <a class="btn btn-sm btn-ghost" routerLink="/reports">📊 {{ 'fin.toExcel' | t }}</a>
      </div>
      <div class="card bg-base-100 shadow"><div class="overflow-x-auto">
        <table class="table table-sm">
          <thead><tr><th>{{ 'fin.f.date' | t }}</th><th>{{ 'fin.f.type' | t }}</th><th>{{ 'fin.f.category' | t }}</th><th>{{ 'fin.f.description' | t }}</th><th>{{ 'fin.f.account' | t }}</th><th class="text-right">{{ 'fin.f.amount' | t }}</th><th class="text-right">{{ base() }}</th><th></th></tr></thead>
          <tbody>
            @for (r of rows(); track r.kind + r.id) {
              <tr class="hover cursor-pointer" [class.opacity-50]="r.status === 'void'" (click)="openRow(r)">
                <td class="font-mono whitespace-nowrap">{{ r.date }}</td>
                <td><span class="badge badge-sm" [class]="badge(r.type)">{{ 'fin.type.' + r.type | t }}</span></td>
                <td class="whitespace-nowrap">{{ 'fin.cat.' + r.category | t }}</td>
                <td><div [class.line-through]="r.status === 'void'">{{ r.description || '—' }}</div>@if (r.counterparty) { <div class="text-xs opacity-60">{{ r.counterparty }}</div> }</td>
                <td class="whitespace-nowrap">{{ r.account || '—' }}@if (r.to_account) { → {{ r.to_account }} }</td>
                <td class="text-right font-mono whitespace-nowrap" [class.text-success]="r.type === 'income'" [class.text-error]="r.type === 'expense' || r.type === 'refund'">{{ sign(r) }}{{ fmt(r.amount, r.currency) }}@if (r.fee) { <div class="text-xs opacity-60">−{{ fmt(r.fee, r.currency) }} {{ 'fin.fee' | t }}</div> }</td>
                <td class="text-right font-mono whitespace-nowrap">{{ r.base == null ? '?' : num(r.base) }}</td>
                <td class="whitespace-nowrap">@if (r.has_file) { 📎 }@if (r.kind === 'sale') { <span class="badge badge-ghost badge-xs">{{ 'fin.auto' | t }}</span> }@if (r.recurring_id) { 🔁 }
                  @if (r.kind === 'sale' || r.kind === 'entry') { <a class="btn btn-ghost btn-xs" [href]="'/api/receipts/' + (r.kind === 'sale' ? 'payment' : 'entry') + '/' + r.id + '/pdf'" [title]="'rcpt.download' | t" (click)="$event.stopPropagation()">📄</a> }</td>
              </tr>
            } @empty { <tr><td colspan="8" class="text-center opacity-60 py-6">{{ 'fin.none' | t }}</td></tr> }
          </tbody>
        </table>
      </div></div>
      <div class="flex items-center gap-2 mt-2 text-sm opacity-70"><span class="grow">{{ rows().length }} / {{ ltotal() }}</span>
        @if (rows().length < ltotal()) { <button class="btn btn-sm" (click)="loadLedger(true)">{{ 'fin.more' | t }}</button> }</div>
    }

    <!-- ===== Gastos fijos ===== -->
    @if (tab() === 'recurring') {
      <div class="flex items-center mb-3"><p class="text-sm opacity-70 grow">{{ 'fin.recHelp' | t }}</p>@if (canEdit) { <button class="btn btn-sm btn-primary" (click)="openRec(null)">+ {{ 'fin.newRec' | t }}</button> }</div>
      <div class="card bg-base-100 shadow"><div class="overflow-x-auto"><table class="table table-sm">
        <thead><tr><th>{{ 'fin.f.name' | t }}</th><th>{{ 'fin.f.category' | t }}</th><th>{{ 'fin.f.every' | t }}</th><th>{{ 'fin.f.next' | t }}</th><th>{{ 'fin.f.account' | t }}</th><th class="text-right">{{ 'fin.f.amount' | t }}</th></tr></thead>
        <tbody>@for (r of recurring(); track r.id) {
          <tr class="hover cursor-pointer" [class.opacity-50]="!r.active" (click)="openRec(r)"><td>{{ r.name }}</td><td>{{ 'fin.cat.' + r.category | t }}</td><td>{{ 'fin.every.' + r.every | t }}</td><td class="font-mono">{{ r.active ? r.next_date : ('fin.paused' | t) }}</td><td>{{ accName(r.account_id) }}</td><td class="text-right font-mono">{{ fmt(r.amount, r.currency) }}</td></tr>
        } @empty { <tr><td colspan="6" class="text-center opacity-60 py-6">{{ 'fin.none' | t }}</td></tr> }</tbody>
      </table></div></div>
      @if (recMonthly()) { <div class="text-sm mt-2 opacity-70">{{ 'fin.recMonthly' | t }}: <b>{{ money(recMonthly()) }}</b></div> }
    }

    <!-- ===== Cuentas ===== -->
    @if (tab() === 'accounts') {
      <div class="flex items-center mb-3"><p class="text-sm opacity-70 grow">{{ 'fin.accHelp' | t }}</p>@if (canEdit) { <button class="btn btn-sm btn-primary" (click)="openAcc(null)">+ {{ 'fin.newAcc' | t }}</button> }</div>
      <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        @for (a of accounts(); track a.id) {
          <div class="card bg-base-100 shadow cursor-pointer hover:shadow-lg" [class.opacity-50]="a.active === false" (click)="openAcc(a)"><div class="card-body p-4 gap-1">
            <div class="flex items-center gap-2"><span class="font-semibold grow">{{ a.name }}</span><span class="badge badge-ghost badge-sm">{{ 'fin.kind.' + a.kind | t }}</span></div>
            <div class="text-2xl font-mono" [class.text-error]="(bal(a.id)?.balance ?? 0) < 0">{{ fmt(bal(a.id)?.balance ?? a.initial, a.currency) }}</div>
            @if (a.currency !== base() && bal(a.id)?.base != null) { <div class="text-xs opacity-60">≈ {{ money(bal(a.id).base) }}</div> }
            @if (bal(a.id)?.incomplete) { <div class="text-xs text-warning">⚠️ {{ 'fin.incomplete' | t }}</div> }
            <div class="text-xs opacity-60">{{ 'fin.f.initial' | t }}: {{ fmt(a.initial, a.currency) }} · {{ a.initial_date }}</div>
            @if (mappedMethods(a.id)) { <div class="text-xs opacity-70">💳 {{ mappedMethods(a.id) }}</div> }
            <button class="btn btn-xs btn-ghost self-start mt-1" (click)="$event.stopPropagation(); facc = a.id; go('ledger')">{{ 'fin.seeMoves' | t }} →</button>
          </div></div>
        } @empty { <div class="opacity-60 text-sm">{{ 'fin.noAccounts' | t }}</div> }
      </div>
    }

    <!-- ===== Configuración ===== -->
    @if (tab() === 'settings') { @if (cfg(); as c) {
      <div class="grid gap-4 xl:grid-cols-2">
        <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
          <div class="font-semibold">{{ 'fin.baseCur' | t }}</div>
          <div class="flex flex-wrap items-end gap-3">
            <label class="form-control w-32"><span class="label-text">{{ 'fin.baseCur' | t }}</span><input class="input input-bordered input-sm uppercase" maxlength="5" [(ngModel)]="c.base" [disabled]="!canEdit" /></label>
            <label class="label cursor-pointer gap-2"><input type="checkbox" class="toggle toggle-sm" [(ngModel)]="c.auto_rates" [disabled]="!canEdit" /><span class="label-text">{{ 'fin.autoRates' | t }}</span></label>
          </div>
          <p class="text-xs opacity-70">{{ 'fin.baseHelp' | t }}</p>
          <div class="divider my-0"></div>
          <div class="font-semibold">{{ 'fin.feesTitle' | t }}</div>
          <p class="text-xs opacity-70">{{ 'fin.feesHelp' | t }}</p>
          <table class="table table-sm"><thead><tr><th>{{ 'fin.method' | t }}</th><th>%</th><th>{{ 'fin.fixed' | t }}</th><th>{{ 'fin.f.account' | t }}</th></tr></thead><tbody>
            @for (m of c.methods; track m.id) { <tr>
              <td>{{ m.name }}</td>
              <td><input type="number" step="0.01" min="0" max="50" class="input input-bordered input-xs w-20" [(ngModel)]="feeOf(m.id).pct" [disabled]="!canEdit" /></td>
              <td><input type="number" step="0.01" min="0" class="input input-bordered input-xs w-20" [(ngModel)]="feeOf(m.id).fixed" [disabled]="!canEdit" /></td>
              <td><select class="select select-bordered select-xs" [(ngModel)]="c.method_accounts[m.id]" [disabled]="!canEdit"><option [ngValue]="undefined">—</option>@for (a of accounts(); track a.id) { <option [ngValue]="a.id">{{ a.name }} ({{ a.currency }})</option> }</select></td>
            </tr> }
          </tbody></table>
          @if (canEdit) { <button class="btn btn-primary btn-sm self-end" (click)="saveSettings()">{{ 'common.save' | t }}</button> }
        </div></div>
        <div class="card bg-base-100 shadow"><div class="card-body p-4 gap-3">
          <div class="flex items-center gap-2"><div class="font-semibold grow">{{ 'fin.rates' | t }}</div>@if (canEdit) { <button class="btn btn-sm" (click)="refreshRates()">🔄 {{ 'fin.refreshRates' | t }}</button> }</div>
          <p class="text-xs opacity-70">{{ 'fin.ratesHelp' | t }}</p>
          @if (canEdit) {
            <div class="flex flex-wrap items-end gap-2">
              <label class="form-control"><span class="label-text text-xs">{{ 'fin.f.date' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="nr.date" /></label>
              <label class="form-control w-24"><span class="label-text text-xs">{{ 'fin.f.currency' | t }}</span><input class="input input-bordered input-sm uppercase" maxlength="5" list="fin-curs" [(ngModel)]="nr.currency" /></label>
              <label class="form-control w-32"><span class="label-text text-xs">{{ 'fin.perUsd' | t }}</span><input type="number" step="0.0001" class="input input-bordered input-sm" [(ngModel)]="nr.per_usd" /></label>
              <button class="btn btn-sm btn-primary" [disabled]="!nr.currency || !nr.per_usd" (click)="addRate()">+</button>
            </div>
          }
          <div class="overflow-y-auto max-h-96"><table class="table table-xs"><thead><tr><th>{{ 'fin.f.currency' | t }}</th><th>{{ 'fin.f.date' | t }}</th><th class="text-right">{{ 'fin.perUsd' | t }}</th><th>{{ 'fin.source' | t }}</th><th></th></tr></thead><tbody>
            @for (r of ratesDesc(); track r.currency + r.date) { <tr><td>{{ r.currency }}</td><td class="font-mono">{{ r.date }}</td><td class="text-right font-mono">{{ r.per_usd }}</td><td class="text-xs opacity-60">{{ r.source }}</td>
              <td>@if (canDelete) { <button class="btn btn-ghost btn-xs" (click)="delRate(r)">✕</button> }</td></tr> }
            @empty { <tr><td colspan="5" class="opacity-60">{{ 'fin.none' | t }}</td></tr> }
          </tbody></table></div>
        </div></div>
      </div>
    } }
    <datalist id="fin-curs">@for (x of currencies(); track x) { <option [value]="x"></option> }</datalist>

    <!-- ===== Modal: movimiento ===== -->
    @if (e) {
      <dialog class="modal modal-open"><div class="modal-box max-w-2xl">
        <h3 class="font-bold text-lg mb-3">{{ (e.kind === 'sale' ? 'fin.sale' : e.id ? 'fin.entry' : 'fin.newEntry') | t }}
          @if (e.status === 'void') { <span class="badge badge-error ms-2">{{ 'fin.void' | t }}</span> }</h3>
        @if (e.kind === 'sale') {
          <div class="grid grid-cols-2 gap-2 text-sm">
            <div class="opacity-60">{{ 'fin.f.date' | t }}</div><div class="font-mono">{{ e.date }}</div>
            <div class="opacity-60">{{ 'fin.f.amount' | t }}</div><div class="font-mono">{{ fmt(e.amount, e.currency) }} @if (e.base != null && e.currency !== base()) { <span class="opacity-60">≈ {{ money(e.base) }}</span> }</div>
            <div class="opacity-60">{{ 'fin.fee' | t }}</div><div class="font-mono">{{ fmt(e.fee || 0, e.currency) }}</div>
            <div class="opacity-60">{{ 'fin.f.description' | t }}</div><div>{{ e.description }}</div>
            <div class="opacity-60">{{ 'fin.f.counterparty' | t }}</div><div>@if (e.client_id) { <a class="link" [routerLink]="['/clients', e.client_id]" (click)="e = null">{{ e.counterparty || e.client_id }}</a> } @else { — }</div>
            <div class="opacity-60">{{ 'fin.f.account' | t }}</div><div>{{ e.account || '—' }}</div>
            <div class="opacity-60">{{ 'fin.g.by_country' | t }}</div><div>{{ e.country || '—' }} · {{ srcLabel(e.source) }}</div>
            <div class="opacity-60">{{ 'fin.f.reference' | t }}</div><div class="font-mono">{{ e.reference || '—' }}</div>
            <div class="opacity-60">{{ 'fin.confirmedBy' | t }}</div><div>{{ e.by || '—' }}</div>
            <div class="opacity-60">ID</div><div class="font-mono text-xs">{{ e.id }}</div>
          </div>
          <p class="text-xs opacity-70 mt-3">{{ 'fin.saleHelp' | t }}</p>
        } @else {
          <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            <label class="form-control"><span class="label-text">{{ 'fin.f.type' | t }}</span>
              <select class="select select-bordered select-sm" [(ngModel)]="e.type" (ngModelChange)="e.category = cats($event)[0]" [disabled]="!editable()">@for (x of types; track x) { <option [value]="x">{{ 'fin.type.' + x | t }}</option> }</select></label>
            <label class="form-control"><span class="label-text">{{ 'fin.f.date' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="e.date" [disabled]="!editable()" /></label>
            <label class="form-control"><span class="label-text">{{ 'fin.f.category' | t }}</span>
              <select class="select select-bordered select-sm" [(ngModel)]="e.category" [disabled]="!editable()">@for (c of cats(e.type); track c) { <option [value]="c">{{ 'fin.cat.' + c | t }}</option> }</select></label>
            <label class="form-control"><span class="label-text">{{ 'fin.f.amount' | t }}</span><input type="number" step="0.01" min="0" class="input input-bordered input-sm" [(ngModel)]="e.amount" [disabled]="!editable()" /></label>
            <label class="form-control"><span class="label-text">{{ 'fin.f.currency' | t }}</span><input class="input input-bordered input-sm uppercase" maxlength="5" list="fin-curs" [(ngModel)]="e.currency" [disabled]="!editable()" /></label>
            <label class="form-control"><span class="label-text">{{ (e.type === 'transfer' ? 'fin.f.from' : 'fin.f.account') | t }}</span>
              <select class="select select-bordered select-sm" [(ngModel)]="e.account_id" [disabled]="!editable()"><option [ngValue]="null">—</option>@for (a of accounts(); track a.id) { <option [ngValue]="a.id">{{ a.name }} ({{ a.currency }})</option> }</select></label>
            @if (e.type === 'transfer') {
              <label class="form-control"><span class="label-text">{{ 'fin.f.to' | t }}</span>
                <select class="select select-bordered select-sm" [(ngModel)]="e.to_account_id" [disabled]="!editable()"><option [ngValue]="null">—</option>@for (a of accounts(); track a.id) { <option [ngValue]="a.id">{{ a.name }} ({{ a.currency }})</option> }</select></label>
            }
            <label class="form-control md:col-span-2"><span class="label-text">{{ 'fin.f.counterparty' | t }}</span><input class="input input-bordered input-sm" maxlength="120" [(ngModel)]="e.counterparty" [disabled]="!editable()" /></label>
            <label class="form-control"><span class="label-text">{{ 'fin.f.reference' | t }}</span><input class="input input-bordered input-sm" maxlength="120" [(ngModel)]="e.reference" [disabled]="!editable()" /></label>
            <label class="form-control col-span-2 md:col-span-3"><span class="label-text">{{ 'fin.f.description' | t }}</span><textarea class="textarea textarea-bordered textarea-sm" maxlength="300" [(ngModel)]="e.description" [disabled]="!editable()"></textarea></label>
          </div>
          @if (e.id) {
            <div class="flex flex-wrap items-center gap-2 mt-3 text-sm">
              <span>📎</span>
              @if (e.file) { <a class="link" [href]="'/api/finance/entries/' + e.id + '/file'" target="_blank">{{ 'fin.seeFile' | t }}</a> } @else { <span class="opacity-60">{{ 'fin.noFile' | t }}</span> }
              @if (canEdit && e.status !== 'void') { <label class="btn btn-xs">{{ (e.file ? 'fin.replaceFile' : 'fin.attach') | t }}<input type="file" class="hidden" accept="image/*,application/pdf" (change)="upload($event)" /></label> }
            </div>
            @if (e.status === 'void') { <div class="alert alert-error text-sm mt-3">{{ 'fin.voidReason' | t }}: {{ e.void_reason }}</div> }
            <div class="mt-4"><div class="font-semibold text-sm mb-1">{{ 'fin.history' | t }}</div>
              <ul class="text-xs space-y-1 max-h-48 overflow-y-auto">
                @for (h of e.history; track $index) {
                  <li><span class="font-mono opacity-60">{{ when(h.at) }}</span> · <b>{{ 'fin.h.' + h.action | t }}</b> · {{ h.by || '—' }}
                    @for (c of changes(h.changes); track c.k) { <div class="ms-4 opacity-80">{{ c.k }}: <span class="line-through">{{ c.a }}</span> → {{ c.b }}</div> }
                    @if (h.reason) { <div class="ms-4 opacity-80">{{ h.reason }}</div> }</li>
                }
              </ul></div>
          } @else { <p class="text-xs opacity-70 mt-3">{{ 'fin.attachAfter' | t }}</p> }
        }
        <div class="modal-action">
          @if (e.id && e.kind !== 'sale' && e.status !== 'void' && canEdit) { <button class="btn btn-error btn-outline btn-sm me-auto" (click)="voidEntry()">{{ 'fin.doVoid' | t }}</button> }
          <button class="btn btn-sm" (click)="e = null">{{ 'common.cancel' | t }}</button>
          @if (e.kind !== 'sale' && editable()) { <button class="btn btn-primary btn-sm" [disabled]="!e.amount || !e.currency || !e.date" (click)="saveEntry()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="e = null"></div></dialog>
    }

    <!-- ===== Modal: gasto fijo ===== -->
    @if (rc) {
      <dialog class="modal modal-open"><div class="modal-box max-w-lg">
        <h3 class="font-bold text-lg mb-3">{{ (rc.id ? 'fin.rec' : 'fin.newRec') | t }}</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control col-span-2"><span class="label-text">{{ 'fin.f.name' | t }}</span><input class="input input-bordered input-sm" maxlength="80" [(ngModel)]="rc.name" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.amount' | t }}</span><input type="number" step="0.01" class="input input-bordered input-sm" [(ngModel)]="rc.amount" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.currency' | t }}</span><input class="input input-bordered input-sm uppercase" maxlength="5" list="fin-curs" [(ngModel)]="rc.currency" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.category' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="rc.category" [disabled]="!canEdit">@for (c of cats('expense'); track c) { <option [value]="c">{{ 'fin.cat.' + c | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.account' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="rc.account_id" [disabled]="!canEdit"><option [ngValue]="null">—</option>@for (a of accounts(); track a.id) { <option [ngValue]="a.id">{{ a.name }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.every' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="rc.every" [disabled]="!canEdit">@for (x of everies; track x) { <option [value]="x">{{ 'fin.every.' + x | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.next' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="rc.next_date" [disabled]="!canEdit" /></label>
          <label class="form-control col-span-2"><span class="label-text">{{ 'fin.f.counterparty' | t }}</span><input class="input input-bordered input-sm" maxlength="120" [(ngModel)]="rc.counterparty" [disabled]="!canEdit" /></label>
          <label class="label cursor-pointer justify-start gap-2 col-span-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="rc.active" [disabled]="!canEdit" /><span class="label-text">{{ 'fin.active' | t }}</span></label>
        </div>
        <p class="text-xs opacity-70 mt-2">{{ 'fin.recHelp2' | t }}</p>
        <div class="modal-action">
          @if (rc.id && canDelete) { <button class="btn btn-error btn-outline btn-sm me-auto" (click)="delRec()">{{ 'common.delete' | t }}</button> }
          <button class="btn btn-sm" (click)="rc = null">{{ 'common.cancel' | t }}</button>
          @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!rc.name || !rc.amount || !rc.currency || !rc.next_date" (click)="saveRec()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="rc = null"></div></dialog>
    }

    <!-- ===== Modal: cuenta ===== -->
    @if (ac) {
      <dialog class="modal modal-open"><div class="modal-box max-w-lg">
        <h3 class="font-bold text-lg mb-3">{{ (ac.id ? 'fin.acc' : 'fin.newAcc') | t }}</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="form-control col-span-2"><span class="label-text">{{ 'fin.f.name' | t }}</span><input class="input input-bordered input-sm" maxlength="60" [(ngModel)]="ac.name" [disabled]="!canEdit" placeholder="Yape, BCP, Binance…" /></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.currency' | t }}</span><input class="input input-bordered input-sm uppercase" maxlength="5" list="fin-curs" [(ngModel)]="ac.currency" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.kind' | t }}</span><select class="select select-bordered select-sm" [(ngModel)]="ac.kind" [disabled]="!canEdit">@for (k of kinds; track k) { <option [value]="k">{{ 'fin.kind.' + k | t }}</option> }</select></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.initial' | t }}</span><input type="number" step="0.01" class="input input-bordered input-sm" [(ngModel)]="ac.initial" [disabled]="!canEdit" /></label>
          <label class="form-control"><span class="label-text">{{ 'fin.f.initialDate' | t }}</span><input type="date" class="input input-bordered input-sm" [(ngModel)]="ac.initial_date" [disabled]="!canEdit" /></label>
          <label class="form-control col-span-2"><span class="label-text">{{ 'fin.f.notes' | t }}</span><textarea class="textarea textarea-bordered textarea-sm" maxlength="300" [(ngModel)]="ac.notes" [disabled]="!canEdit"></textarea></label>
          <label class="label cursor-pointer justify-start gap-2 col-span-2"><input type="checkbox" class="checkbox checkbox-sm" [(ngModel)]="ac.active" [disabled]="!canEdit" /><span class="label-text">{{ 'fin.active' | t }}</span></label>
        </div>
        <div class="modal-action">
          <button class="btn btn-sm" (click)="ac = null">{{ 'common.cancel' | t }}</button>
          @if (canEdit) { <button class="btn btn-primary btn-sm" [disabled]="!ac.name || !ac.currency" (click)="saveAcc()">{{ 'common.save' | t }}</button> }
        </div>
      </div><div class="modal-backdrop" (click)="ac = null"></div></dialog>
    }
  `,
})
export class Finance implements OnInit {
  private api = inject(Api); private i18n = inject(I18n);
  act = inject(Act); auth = inject(Auth);
  canCreate = this.auth.can('finance', 'create'); canEdit = this.auth.can('finance', 'update'); canDelete = this.auth.can('finance', 'delete');
  tabs: Tab[] = ['summary', 'ledger', 'recurring', 'accounts', 'settings'];
  periods = ['month', 'last_month', 'quarter', 'year', '12m', 'all', 'custom'];
  types = ['income', 'expense', 'refund', 'transfer']; kinds = KINDS; everies = ['weekly', 'monthly', 'yearly'];
  groups = ['by_method', 'by_plan', 'by_country', 'by_source', 'expenses_by_category', 'income_by_category'];

  tab = signal<Tab>('summary'); period = signal('month');
  from = ''; to = '';
  sum = signal<any>(null); cfg = signal<any>(null);
  rows = signal<any[]>([]); ltotal = signal(0);
  accounts = signal<any[]>([]); recurring = signal<any[]>([]);
  fq = ''; ftype = ''; fcat = ''; facc = ''; fcur = ''; fvoid = false;
  e: any = null; rc: any = null; ac: any = null;
  nr: any = { date: day(new Date()), currency: '', per_usd: null };

  base = computed(() => this.sum()?.base || this.cfg()?.base || 'USD');
  currencies = computed<string[]>(() => this.cfg()?.currencies || ['USD']);
  editable = () => (this.e?.id ? this.canEdit && this.e.status !== 'void' : this.canCreate);
  cats = (t: string): string[] => this.cfg()?.categories?.[t] || [];
  filterCats = (): string[] => (this.ftype ? (this.ftype === 'income' ? ['sales', ...this.cats('income')] : this.cats(this.ftype)) : ['sales', ...new Set<string>(Object.values(this.cfg()?.categories || {}).flat() as string[])]);
  badge = (t: string) => TYPE_BADGE[t] || 'badge-ghost';
  sign = (r: any) => (r.type === 'income' ? '+' : r.type === 'transfer' ? '' : '−');
  accName = (id: string) => this.accounts().find((a) => a.id === id)?.name || '—';
  bal = (id: string): any => this.sum()?.balances?.find((b: any) => b.id === id);
  mappedMethods = (id: string) => (this.cfg()?.methods || []).filter((m: any) => this.cfg().method_accounts?.[m.id] === id).map((m: any) => m.name).join(', ');
  ratesDesc = computed(() => [...(this.cfg()?.rates || [])].sort((a: any, b: any) => (b.date + a.currency).localeCompare(a.date + b.currency)));
  curRows = computed(() => Object.entries(this.sum()?.by_currency || {}).map(([cur, v]: any) => ({ cur, ...v })));
  recMonthly = computed(() => {
    const f: Record<string, number> = { weekly: 52 / 12, monthly: 1, yearly: 1 / 12 }; let t = 0;
    for (const r of this.recurring()) { if (!r.active) continue; const v = this.toBase(r.amount, r.currency); if (v != null) t += v * (f[r.every] || 1); }
    return Math.round(t * 100) / 100;
  });
  private seriesMax = computed(() => Math.max(1, ...(this.sum()?.series || []).flatMap((m: any) => [m.income, m.expense])));
  pct = (v: number) => Math.max(0, (v / this.seriesMax()) * 100);
  gmax = (l: any[]) => Math.max(1, ...l.map((x) => x.base));
  glabel = (g: string, x: any) => (g.endsWith('_category') ? this.tr('fin.cat.' + x.key, x.key) : g === 'by_source' ? this.srcLabel(x.key) : x.label);
  srcLabel = (k: string) => this.tr('fin.src.' + k, k || '—');
  private tr(key: string, fallback: string) { const t = this.i18n.t(key as any); return t === key ? fallback : t; }

  kpiCards = computed(() => {
    const s = this.sum(); if (!s) return []; const k = s.kpis, T = (x: string) => this.i18n.t(x as any);
    return [
      { key: 'income', value: this.money(k.income), sub: `${T('fin.k.sales')} ${this.money(k.sales)}`, tone: '' },
      { key: 'expenses', value: this.money(k.expenses), sub: k.refunds ? `${T('fin.k.refunds')} ${this.money(k.refunds)}` : '', tone: '' },
      { key: 'fees', value: this.money(k.fees), sub: '', tone: '' },
      { key: 'net', value: this.money(k.net), sub: `${T('fin.k.margin')} ${k.margin}%`, tone: k.net >= 0 ? 'good' : 'bad' },
      { key: 'mrr', value: this.money(k.mrr), sub: `${k.active_subscriptions} ${T('fin.k.activeSubs')}`, tone: '' },
      { key: 'sales_count', value: String(k.sales_count), sub: `${T('fin.k.new')} ${k.new_sales} · ${T('fin.k.renewals')} ${k.renewals}`, tone: '' },
      { key: 'avg_ticket', value: this.money(k.avg_ticket), sub: '', tone: '' },
      { key: 'pending', value: String(k.pending_count), sub: k.pending_count ? '≈ ' + this.money(k.pending_base) : '', tone: '' },
    ];
  });

  // ---- formato ----
  num(v: number) { return new Intl.NumberFormat(this.i18n.lang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v) || 0); }
  fmt(v: number, cur: string) { try { return new Intl.NumberFormat(this.i18n.lang(), { style: 'currency', currency: cur, currencyDisplay: 'code' }).format(Number(v) || 0); } catch { return `${this.num(v)} ${cur}`; } }
  money(v: number) { return this.fmt(v, this.base()); }
  when(v: any) { return v ? new Date(v).toLocaleString(this.i18n.lang()) : ''; }
  changes(c: any) {
    const alias: Record<string, string> = { account_id: 'account', to_account_id: 'to' };
    return Object.entries(c || {}).map(([k, v]: any) => ({ k: this.tr('fin.f.' + (alias[k] || k), k), a: v[0] ?? '—', b: v[1] ?? '—' }));
  }
  private toBase(amount: number, cur: string) {
    const s = this.cfg(); if (!s) return null; const today = day(new Date());
    const rate = (c: string) => { if (c === 'USD') return 1; const l = (s.rates || []).filter((x: any) => x.currency === c && x.date <= today); return l.length ? l[l.length - 1].per_usd : c === 'USDT' ? 1 : null; };
    if (cur === s.base) return amount;
    const a = rate(cur), b = rate(s.base); return a && b ? (amount / a) * b : null;
  }
  feeOf(id: string) { const c = this.cfg(); c.fees ||= {}; return (c.fees[id] ||= { pct: 0, fixed: 0 }); }

  // ---- carga ----
  async ngOnInit() { await Promise.all([this.loadCfg(), this.loadAccounts(), this.loadSummary()]); }
  private range(): Record<string, string | undefined> {
    const now = new Date(), y = now.getFullYear(), m = now.getMonth(), d = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm, dd)).toISOString().slice(0, 10);
    switch (this.period()) {
      case 'month': return { from: d(y, m, 1) };
      case 'last_month': return { from: d(y, m - 1, 1), to: d(y, m, 0) };
      case 'quarter': return { from: d(y, Math.floor(m / 3) * 3, 1) };
      case 'year': return { from: d(y, 0, 1) };
      case '12m': return { from: d(y, m - 11, 1) };
      case 'custom': return { from: this.from || undefined, to: this.to || undefined };
      default: return {};
    }
  }
  setPeriod(p: string) {
    this.period.set(p);
    if (p === 'custom' && !this.from) { this.to = day(new Date()); this.from = this.to.slice(0, 8) + '01'; }
    this.reload();
  }
  reload() { if (this.tab() === 'ledger') this.loadLedger(); this.loadSummary(); }
  go(t: Tab) {
    this.tab.set(t);
    if (t === 'ledger') this.loadLedger();
    if (t === 'recurring') { this.loadRecurring(); this.loadCfg(); }
    if (t === 'accounts') { this.loadAccounts(); this.loadSummary(); this.loadCfg(); }
    if (t === 'settings') { this.loadCfg(); this.loadAccounts(); }
  }
  async loadSummary() { const r = await this.act.run(() => this.api.get('/api/finance/summary', this.range())); if (r) this.sum.set(r); }
  async loadCfg() { const r: any = await this.act.run(() => this.api.get('/api/finance/settings')); if (r) { r.method_accounts ||= {}; r.fees ||= {}; this.cfg.set(r); } }
  async loadAccounts() { const r: any = await this.act.run(() => this.api.get('/api/finance/accounts')); if (r) this.accounts.set(r.accounts); }
  async loadRecurring() { const r: any = await this.act.run(() => this.api.get('/api/finance/recurring')); if (r) this.recurring.set(r.recurring); }
  async loadLedger(more = false) {
    const off = more ? this.rows().length : 0;
    const r: any = await this.act.run(() => this.api.get('/api/finance/ledger', { ...this.range(), type: this.ftype, category: this.fcat, account: this.facc, currency: this.fcur, q: this.fq, void: this.fvoid ? '1' : '', limit: '100', offset: String(off) }));
    if (r) { this.rows.set(more ? [...this.rows(), ...r.rows] : r.rows); this.ltotal.set(r.total); }
  }
  private async refreshAll() { await Promise.all([this.loadSummary(), this.tab() === 'ledger' ? this.loadLedger() : null]); }

  // ---- movimientos ----
  newEntry(type: string) {
    this.e = { id: null, kind: 'entry', type, date: day(new Date()), amount: null, currency: this.base(), category: this.cats(type)[0], account_id: null, to_account_id: null, description: '', counterparty: '', reference: '' };
  }
  async openRow(r: any) {
    if (r.kind === 'sale') { this.e = { ...r }; return; }
    const x: any = await this.act.run(() => this.api.get(`/api/finance/entries/${r.id}`)); if (x) this.e = { ...x, kind: 'entry' };
  }
  async saveEntry() {
    const e = this.e, body = { type: e.type, date: e.date, amount: Number(e.amount), currency: String(e.currency).toUpperCase(), category: e.category, account_id: e.account_id, to_account_id: e.to_account_id, description: e.description, counterparty: e.counterparty, reference: e.reference };
    const r: any = await this.act.run(() => (e.id ? this.api.put(`/api/finance/entries/${e.id}`, body) : this.api.post('/api/finance/entries', body)), 'common.saved');
    if (!r) return;
    this.e = e.id ? null : { ...r, kind: 'entry' }; // al crear queda abierto para adjuntar el comprobante
    await this.refreshAll();
  }
  async voidEntry() {
    const reason = prompt(this.i18n.t('fin.voidAsk' as any)); if (!reason || !reason.trim()) return;
    if (await this.act.run(() => this.api.post(`/api/finance/entries/${this.e.id}/void`, { reason }), 'common.saved')) { this.e = null; await this.refreshAll(); }
  }
  async upload(ev: Event) {
    const f = (ev.target as HTMLInputElement).files?.[0]; if (!f) return;
    if (await this.act.run(() => this.api.upload(`/api/finance/entries/${this.e.id}/file`, f), 'common.saved')) { await this.openRow({ id: this.e.id, kind: 'entry' }); await this.refreshAll(); }
  }

  // ---- gastos fijos ----
  openRec(r: any) { this.rc = r ? { ...r } : { id: null, name: '', amount: null, currency: this.base(), category: 'servers', account_id: null, every: 'monthly', next_date: day(new Date()), counterparty: '', active: true }; }
  async saveRec() {
    const b = { ...this.rc, amount: Number(this.rc.amount), currency: String(this.rc.currency).toUpperCase() };
    if (await this.act.run(() => this.api.post('/api/finance/recurring', b), 'common.saved')) { this.rc = null; await this.loadRecurring(); }
  }
  async delRec() {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    if (await this.act.run(() => this.api.delete(`/api/finance/recurring/${this.rc.id}`), 'common.saved')) { this.rc = null; await this.loadRecurring(); }
  }

  // ---- cuentas ----
  openAcc(a: any) { this.ac = a ? { ...a } : { id: null, name: '', currency: this.base(), kind: 'wallet', initial: 0, initial_date: day(new Date()), notes: '', active: true }; }
  async saveAcc() {
    const b = { ...this.ac, currency: String(this.ac.currency).toUpperCase(), initial: Number(this.ac.initial) || 0 };
    if (await this.act.run(() => this.api.post('/api/finance/accounts', b), 'common.saved')) { this.ac = null; await Promise.all([this.loadAccounts(), this.loadSummary(), this.loadCfg()]); }
  }

  // ---- configuración ----
  async saveSettings() {
    const c = this.cfg();
    const r = await this.act.run(() => this.api.put('/api/finance/settings', { base: String(c.base).toUpperCase(), auto_rates: !!c.auto_rates, fees: c.fees, method_accounts: c.method_accounts }), 'common.saved');
    if (r) { await this.loadCfg(); await this.loadSummary(); }
  }
  async addRate() {
    const body = { date: this.nr.date, currency: String(this.nr.currency).toUpperCase(), per_usd: Number(this.nr.per_usd) };
    if (await this.act.run(() => this.api.post('/api/finance/rates', body), 'common.saved')) { this.nr = { date: this.nr.date, currency: '', per_usd: null }; await this.loadCfg(); await this.loadSummary(); }
  }
  async delRate(r: any) {
    if (!confirm(this.i18n.t('common.confirm'))) return;
    if (await this.act.run(() => this.api.post('/api/finance/rates/delete', { date: r.date, currency: r.currency }))) { await this.loadCfg(); await this.loadSummary(); }
  }
  async refreshRates() {
    const r: any = await this.act.run(() => this.api.post('/api/finance/rates/refresh', {}));
    if (r) { await this.loadCfg(); await this.loadSummary(); alert(`${this.i18n.t('fin.ratesUpdated' as any)}: ${(r.updated || []).join(', ') || '—'}`); }
  }
}
