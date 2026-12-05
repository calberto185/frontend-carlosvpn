/** @type {import('tailwindcss').Config} */
// Misma base que el frontend anterior (Tailwind + DaisyUI, temas light/dark).
module.exports = {
  content: ['./src/**/*.{html,ts}', './projects/**/*.{html,ts}'], // panel de admin + área de clientes
  theme: { extend: {} },
  plugins: [require('daisyui')],
  daisyui: { themes: ['light', 'dark'], darkTheme: 'dark', base: true, styled: true, utils: true, logs: false },
};
