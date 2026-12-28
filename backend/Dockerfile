# ==============================================================================
# PhishGuard-AI Backend API Gateway — Production Node LTS Image
# ==============================================================================
FROM node:24-alpine

WORKDIR /app

ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src

# Run as built-in non-root user
USER node

EXPOSE 5000

CMD ["node", "src/server.js"]
