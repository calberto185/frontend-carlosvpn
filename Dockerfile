# Etapa 1: compilar Angular (panel de administración, área de clientes y tienda)
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build frontend --configuration production && npx ng build portal --configuration production && npx ng build shop --configuration production

# Etapa 2: servir archivos estáticos con nginx (sin privilegios de root)
#   :8080 panel de administración (panelvpn)   :8081 área de clientes (mivpn)   :8082 tienda (vpnshop)
FROM nginxinc/nginx-unprivileged:stable-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/frontend/browser /usr/share/nginx/html
COPY --from=build /app/dist/portal/browser /usr/share/nginx/portal
COPY --from=build /app/dist/shop/browser /usr/share/nginx/shop
EXPOSE 8080 8081 8082
