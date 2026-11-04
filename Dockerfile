# Production image for the website + portal (Next.js standalone server).
# Build:  docker build -t nren-readiness .
# Run with docker-compose.prod.yml (app + PostgreSQL + Caddy HTTPS).

FROM node:22.11-alpine AS deps
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM node:22.11-alpine AS build
WORKDIR /app
RUN apk add --no-cache libc6-compat openssl
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG REGISTRY_CHECKER_URL=http://registry-checker:8765
ENV REGISTRY_CHECKER_URL=$REGISTRY_CHECKER_URL
ENV NEXT_TELEMETRY_DISABLED=1
RUN npx prisma generate && npm run build

FROM node:22.11-alpine AS runner
WORKDIR /app
RUN apk add --no-cache openssl && addgroup -S app && adduser -S app -G app \
 && npm install -g prisma@6.16.2 && npm cache clean --force
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
# Next.js standalone server and static assets
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
COPY --from=build --chown=app:app /app/public ./public
# Prisma schema, migrations and generated client (the CLI is installed globally above)
COPY --from=build --chown=app:app /app/prisma ./prisma
COPY --from=build --chown=app:app /app/node_modules/@prisma ./node_modules/@prisma
COPY --from=build --chown=app:app /app/node_modules/.prisma ./node_modules/.prisma
# Persistent, private uploads (evidence, tool files): mount a volume here
RUN mkdir -p /app/storage && chown app:app /app/storage
USER app
EXPOSE 3000
CMD ["sh", "-c", "prisma migrate deploy && node server.js"]
