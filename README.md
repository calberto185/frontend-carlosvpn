# frontend-carlosvpn

Panel de administración de Carlos VPN (Angular 20 + Tailwind + DaisyUI). Se sirve en https://panelvpn.carlosvm.me.

- Idiomas: es (por defecto), en, ru, zh, ar (derecha a izquierda), hi, bn. Todas las claves viven en `src/app/i18n/`; el compilador falla si a un idioma le falta una clave que existe en `es.ts`.
- Sesión: cookie HttpOnly emitida por el backend + cabecera `X-Requested-With: carlosvpn` (protección CSRF). El token nunca llega a JavaScript.
- Permisos: el menú y las pantallas se ajustan al rol; el servidor vuelve a comprobar cada acción.
- Misma URL para la API: Caddy sirve `/api/*` desde el backend, así que no hay CORS ni URLs que configurar.

## Desarrollo

```bash
npm ci
npm start          # http://localhost:4200  (proxy a la API en proxy.conf.json)
npm run build
```

## Despliegue

`master` → PR automático a `prod-VPN` → al aprobarlo, el workflow reutilizable de `infra-carlosvpn` construye la imagen, la despliega en el VPS y comprueba que responde.





