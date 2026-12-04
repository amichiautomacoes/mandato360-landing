FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS dependencies
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund

FROM dependencies AS build
COPY next.config.ts next-env.d.ts tsconfig.json eslint.config.mjs ./
COPY design_system_mandato360/tokens.css ./design_system_mandato360/
COPY src/ ./src/
COPY tests/ ./tests/
COPY scripts/ ./scripts/
COPY public/ ./public/
RUN npm run check && npm run build

FROM base AS production
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=8501

COPY --from=build --chown=node:node /app/.next/standalone ./

USER node
EXPOSE 8501

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD node -e "const http=require('node:http');const request=http.get('http://127.0.0.1:'+(process.env.PORT||8501)+'/api/health',response=>{response.resume();process.exit(response.statusCode===200?0:1)});request.on('error',()=>process.exit(1));request.setTimeout(3000,()=>{request.destroy();process.exit(1)});"

CMD ["node", "server.js"]
