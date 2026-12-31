# Cloud Run Dockerfile for upward-pm (Next.js 16 standalone)
FROM node:20-bookworm-slim AS builder

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_STANDALONE=true

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && corepack enable && corepack prepare pnpm@10.29.1 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY client/apps/upward-pm/package.json ./client/apps/upward-pm/package.json
COPY client/libs/ui/package.json ./client/libs/ui/package.json
COPY client/libs/shared/package.json ./client/libs/shared/package.json
COPY client/libs/core/package.json ./client/libs/core/package.json
COPY client/libs/document-editor/package.json ./client/libs/document-editor/package.json
COPY common/shared-types/package.json ./common/shared-types/package.json
COPY common/utils/package.json ./common/utils/package.json

RUN pnpm install --frozen-lockfile --filter upward-pm...

ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_PM_URL
ARG NEXT_PUBLIC_WEB_URL
ARG NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
ARG NEXT_PUBLIC_DISABLE_SUBSCRIPTIONS

ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_PM_URL=$NEXT_PUBLIC_PM_URL
ENV NEXT_PUBLIC_WEB_URL=$NEXT_PUBLIC_WEB_URL
ENV NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=$NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
ENV NEXT_PUBLIC_DISABLE_SUBSCRIPTIONS=$NEXT_PUBLIC_DISABLE_SUBSCRIPTIONS
ENV NODE_ENV=production

COPY client/libs/ui ./client/libs/ui
COPY client/libs/shared ./client/libs/shared
COPY client/libs/core ./client/libs/core
COPY client/libs/document-editor ./client/libs/document-editor
COPY client/libs/assets ./client/libs/assets
COPY client/apps/upward-pm ./client/apps/upward-pm

RUN pnpm --filter upward-pm build \
  && test -f client/apps/upward-pm/.next/standalone/client/apps/upward-pm/server.js

FROM node:20-bookworm-slim AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/client/apps/upward-pm/.next/standalone ./
COPY --from=builder /app/client/apps/upward-pm/.next/static ./client/apps/upward-pm/.next/static
COPY --from=builder /app/client/apps/upward-pm/public ./client/apps/upward-pm/public

EXPOSE 8080

CMD ["node", "client/apps/upward-pm/server.js"]
