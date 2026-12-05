import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { tap } from 'rxjs/operators';

// Toda llamada lleva la cabecera anti-CSRF del área de clientes y la cookie de sesión (HttpOnly, la gestiona el navegador).
// Si la sesión caducó (401), se vuelve a la pantalla de entrada.
export const portalInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  if (!req.url.startsWith('/api/portal/')) return next(req);
  const r = req.clone({ setHeaders: { 'X-Requested-With': 'carlosvpn-portal' }, withCredentials: true });
  const open = ['/api/portal/login', '/api/portal/verify', '/api/portal/setup', '/api/portal/info'];
  return next(r).pipe(tap({
    error: (e: HttpErrorResponse) => {
      if (e.status === 401 && !open.some((p) => req.url.startsWith(p)) && !router.url.startsWith('/entrar') && !router.url.startsWith('/activar')) router.navigateByUrl('/entrar');
    },
  }));
};

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body?: any) { super(code); }
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private async run<T>(obs: any): Promise<T> {
    try { return (await firstValueFrom(obs)) as T; }
    catch (e) { const h = e as HttpErrorResponse; throw new ApiError(h.status, (h.error && h.error.error) || 'error', h.error); }
  }
  get<T = any>(url: string, params?: Record<string, string | undefined>): Promise<T> {
    const p: Record<string, string> = {}; for (const [k, v] of Object.entries(params || {})) if (v) p[k] = v;
    return this.run<T>(this.http.get(url, { params: p }));
  }
  post<T = any>(url: string, body: unknown = {}): Promise<T> { return this.run<T>(this.http.post(url, body)); }
  patch<T = any>(url: string, body: unknown = {}): Promise<T> { return this.run<T>(this.http.patch(url, body)); }
  delete<T = any>(url: string): Promise<T> { return this.run<T>(this.http.delete(url)); }
}
