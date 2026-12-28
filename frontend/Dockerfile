# ==============================================================================
# PhishGuard-AI Frontend — Multi-stage Production Build (Node + Nginx)
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html postcss.config.js tailwind.config.js vite.config.js ./
COPY src ./src

# Same-origin proxy path by default; Demo Mode disabled by default in production.
# Never pass secrets or API keys as build arguments.
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_ENABLE_DEMO_MODE=false
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_ENABLE_DEMO_MODE=${VITE_ENABLE_DEMO_MODE}

RUN npm run build

# ==============================================================================
# Runtime Stage — Lightweight Nginx serving static bundle & proxying /api/v1
# ==============================================================================
FROM nginx:1.27-alpine AS runtime

RUN rm -f /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
