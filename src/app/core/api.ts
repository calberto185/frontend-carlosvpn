import { HttpClient, HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { tap } from 'rxjs/operators';

// La sesión viaja en una cookie HttpOnly; la cabecera X-Requested-With es la protección CSRF que exige el backend.
export const apiInterceptor: HttpInterceptorFn = (req, next) => {
  const router = inject(Router);
  if (!req.url.startsWith('/api/')) return next(req);
  const r = req.clone({ setHeaders: { 'X-Requested-With': 'carlosvpn' }, withCredentials: true });
  return next(r).pipe(tap({
    error: (e: HttpErrorResponse) => {
      if (e.status === 401 && !req.url.startsWith('/api/auth/login') && !router.url.startsWith('/login') && !router.url.startsWith('/reset')) router.navigateByUrl('/login');
    },
  }));
};

export class ApiError extends Error {
  constructor(public status: number, message: string, public body?: any) { super(message); }
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);

  private async run<T>(obs: any): Promise<T> {
    try { return await firstValueFrom(obs) as T; }
    catch (e) {
      const h = e as HttpErrorResponse;
      throw new ApiError(h.status, (h.error && (h.error.message || h.error.error)) || h.message || 'error', h.error);
    }
  }
  get<T = any>(url: string, params?: Record<string, string | undefined>): Promise<T> {
    const p: Record<string, string> = {};
    for (const [k, v] of Object.entries(params || {})) if (v) p[k] = v;
    return this.run<T>(this.http.get(url, { params: p }));
  }
  post<T = any>(url: string, body: unknown = {}): Promise<T> { return this.run<T>(this.http.post(url, body)); }
  patch<T = any>(url: string, body: unknown = {}): Promise<T> { return this.run<T>(this.http.patch(url, body)); }
  delete<T = any>(url: string): Promise<T> { return this.run<T>(this.http.delete(url)); }
  put<T = any>(url: string, body: unknown = {}): Promise<T> { return this.run<T>(this.http.put(url, body)); }
  // Sube un archivo tal cual (el backend valida su tipo real por el contenido).
  upload<T = any>(url: string, file: Blob): Promise<T> { return this.run<T>(this.http.post(url, file, { headers: { 'Content-Type': file.type || 'application/octet-stream' } })); }
}
