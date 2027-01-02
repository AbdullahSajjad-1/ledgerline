# API image
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-alpine
LABEL org.opencontainers.image.source="https://github.com/AbdullahSajjad-1/ledgerline"
ENV NODE_ENV=production PORT=5000
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json app.js metrics.js server.js ./
COPY config/db.js config/kubernetes.js config/s3.js ./config/
COPY controllers ./controllers
COPY models ./models
COPY routes ./routes
# The "node" user, as a number so Kubernetes can tell it is not root
USER 1000
EXPOSE 5000
HEALTHCHECK --interval=5s --timeout=3s --start-period=10s --retries=5 \
  CMD ["wget", "-qO", "/dev/null", "http://127.0.0.1:5000/health"]
CMD ["node", "server.js"]
