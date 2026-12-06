# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim@sha256:55fb5f5a527ea2c5c4a95f963e48ef90aa38c7b346054fdc8ee9957a2b55d205 AS build
WORKDIR /app
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    npm install --global pnpm@11.25.0 --ignore-scripts
COPY . .
RUN --mount=type=secret,id=proxy_ca \
    if [ -f /run/secrets/proxy_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/proxy_ca; fi; \
    CI=true pnpm install --frozen-lockfile \
 && pnpm build \
 && rm -rf node_modules apps/*/node_modules packages/*/node_modules \
 && CI=true pnpm install --prod --frozen-lockfile --offline \
 && mkdir -p /app/.local/photos

FROM gcr.io/distroless/nodejs24-debian13:nonroot@sha256:205ca5a5517c7c6177471aa27774daa918e87e291796688877eded3b01e3f8b6
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001
WORKDIR /app
COPY --from=build --chown=65532:65532 /app/package.json /app/pnpm-workspace.yaml /app/tsconfig.json ./
COPY --from=build --chown=65532:65532 /app/node_modules ./node_modules
COPY --from=build --chown=65532:65532 /app/packages ./packages
COPY --from=build --chown=65532:65532 /app/apps/api ./apps/api
COPY --from=build --chown=65532:65532 /app/apps/worker ./apps/worker
COPY --from=build --chown=65532:65532 /app/apps/web/dist ./apps/web/dist
COPY --from=build --chown=65532:65532 /app/.local/photos ./.local/photos
USER 65532:65532
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD ["/nodejs/bin/node", "-e", "fetch('http://127.0.0.1:3001/health/ready').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["--import", "tsx", "apps/api/src/main.ts"]
