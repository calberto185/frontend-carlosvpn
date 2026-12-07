import { Routes } from '@angular/router';
import { authGuard, permGuard } from './core/guards';

// Cada pantalla se carga bajo demanda y exige el permiso "ver" de su clave (la misma que usa el backend).
export const routes: Routes = [
  { path: 'login', loadComponent: () => import('./pages/login').then((m) => m.Login) },
  {
    path: '', canActivate: [authGuard], loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./pages/dashboard').then((m) => m.Dashboard) },
      { path: 'clients', canActivate: [permGuard('clients')], loadComponent: () => import('./pages/clients').then((m) => m.Clients) },
      { path: 'clients/:id', canActivate: [permGuard('clients')], loadComponent: () => import('./pages/client-detail').then((m) => m.ClientDetail) },
      { path: 'inbox', canActivate: [permGuard('messages')], loadComponent: () => import('./pages/inbox').then((m) => m.Inbox) },
      { path: 'subscriptions', canActivate: [permGuard('subscriptions')], loadComponent: () => import('./pages/subscriptions').then((m) => m.Subscriptions) },
      { path: 'payments', canActivate: [permGuard('payments')], loadComponent: () => import('./pages/payments').then((m) => m.Payments) },
      { path: 'plans', canActivate: [permGuard('settings/plans')], loadComponent: () => import('./pages/plans').then((m) => m.Plans) },
      { path: 'payment-methods', canActivate: [permGuard('settings/payment-methods')], loadComponent: () => import('./pages/methods').then((m) => m.Methods) },
      { path: 'countries', canActivate: [permGuard('settings/countries')], loadComponent: () => import('./pages/countries').then((m) => m.Countries) },
      { path: 'servers', canActivate: [permGuard('settings/servers')], loadComponent: () => import('./pages/servers').then((m) => m.Servers) },
      { path: 'settings', canActivate: [permGuard('settings/general')], loadComponent: () => import('./pages/settings').then((m) => m.Settings) },
      { path: 'brand', canActivate: [permGuard('settings/brand')], loadComponent: () => import('./pages/brand').then((m) => m.Brand) },
      { path: 'shop', canActivate: [permGuard('settings/shop')], loadComponent: () => import('./pages/shop-settings').then((m) => m.ShopSettings) },
      { path: 'whatsapp', canActivate: [permGuard('settings/whatsapp')], loadComponent: () => import('./pages/whatsapp-settings').then((m) => m.WhatsappSettings) },
      { path: 'telegram', canActivate: [permGuard('settings/telegram')], loadComponent: () => import('./pages/telegram-settings').then((m) => m.TelegramSettings) },
      { path: 'email', canActivate: [permGuard('settings/email')], loadComponent: () => import('./pages/email-settings').then((m) => m.EmailSettings) },
      { path: 'gateways', canActivate: [permGuard('settings/payment-methods')], loadComponent: () => import('./pages/gateways').then((m) => m.Gateways) },
      { path: 'usage', canActivate: [permGuard('usage')], loadComponent: () => import('./pages/usage').then((m) => m.Usage) },
      { path: 'support-kit', canActivate: [permGuard('messages')], loadComponent: () => import('./pages/support-kit').then((m) => m.SupportKit) },
      { path: 'promotions', canActivate: [permGuard('promotions')], loadComponent: () => import('./pages/promotions').then((m) => m.Promotions) },
      { path: 'finance', canActivate: [permGuard('finance')], loadComponent: () => import('./pages/finance').then((m) => m.Finance) },
      { path: 'reports', canActivate: [permGuard('reports')], loadComponent: () => import('./pages/reports').then((m) => m.Reports) },
      { path: 'api', canActivate: [permGuard('apidocs')], loadComponent: () => import('./pages/api').then((m) => m.ApiPage) },
      { path: 'campaigns', canActivate: [permGuard('campaigns')], loadComponent: () => import('./pages/campaigns').then((m) => m.Campaigns) },
      { path: 'legal', canActivate: [permGuard('settings/legal')], loadComponent: () => import('./pages/legal-settings').then((m) => m.LegalSettings) },
      { path: 'monitor', canActivate: [permGuard('monitor')], loadComponent: () => import('./pages/monitor').then((m) => m.Monitor) },
      { path: 'calendar', canActivate: [permGuard('calendar')], loadComponent: () => import('./pages/calendar').then((m) => m.Calendar) },
      { path: 'notifications', canActivate: [permGuard('notifications')], loadComponent: () => import('./pages/notifications').then((m) => m.Notifications) },
      { path: 'activity', canActivate: [permGuard('activity')], loadComponent: () => import('./pages/activity').then((m) => m.Activity) },
      { path: 'roles', canActivate: [permGuard('roles')], loadComponent: () => import('./pages/roles').then((m) => m.Roles) },
      { path: 'users', canActivate: [permGuard('users')], loadComponent: () => import('./pages/users').then((m) => m.Users) },
    ],
  },
  { path: '**', redirectTo: '' },
];
