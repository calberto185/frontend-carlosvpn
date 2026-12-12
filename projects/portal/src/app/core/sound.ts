import { Injectable, signal } from '@angular/core';

// Sonido de mensaje nuevo: un «pop» corto de dos burbujas, generado en el navegador (sin archivos de audio).
// Los navegadores solo dejan sonar después de que la persona tocó la página: se activa con el primer clic o tecla.
// Se puede silenciar (se recuerda en este navegador).
const KEY = 'cvpn_sound';
@Injectable({ providedIn: 'root' })
export class Sound {
  on = signal((() => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } })());
  private ctx: AudioContext | null = null; private last = 0;
  constructor() {
    const unlock = () => { this.ensure(); window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); };
    window.addEventListener('pointerdown', unlock); window.addEventListener('keydown', unlock);
  }
  toggle() { const v = !this.on(); this.on.set(v); try { localStorage.setItem(KEY, v ? '1' : '0'); } catch { /* */ } if (v) this.play(); }
  private ensure(): AudioContext | null {
    try { if (!this.ctx) this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); } catch { this.ctx = null; }
    return this.ctx;
  }
  play() {
    if (!this.on()) return;
    const now = Date.now(); if (now - this.last < 700) return; this.last = now; // varios mensajes seguidos: un solo sonido
    const c = this.ensure(); if (!c || c.state !== 'running') return;
    const t = c.currentTime;
    const bubble = (at: number, f0: number, f1: number, vol: number) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(f0, t + at); o.frequency.exponentialRampToValueAtTime(f1, t + at + 0.07);
      g.gain.setValueAtTime(0.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.13);
      o.connect(g).connect(c.destination); o.start(t + at); o.stop(t + at + 0.15);
    };
    bubble(0, 520, 980, 0.22); bubble(0.085, 760, 1420, 0.18);
  }
}
