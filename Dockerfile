# Etapa 1: instalar dependências e buildar
FROM node:20-alpine AS builder

WORKDIR /app

# O pacote de componentes é uma dependência local (file:packages/componentes): precisa estar no contexto antes do npm install
COPY package.json package-lock.json* ./
COPY packages ./packages
RUN npm ci

COPY . .

# As duas URLs são lidas pelo servidor do Next em tempo de execução (docker run -e API_URL=... -e INTRA_URL=...). No build só servem para
# conferir se são https://. Uso: docker build --build-arg API_URL=https://api.exemplo.com/ --build-arg INTRA_URL=https://intra.exemplo.com/ .
ARG API_URL
ARG INTRA_URL
# Só para testar o build de produção local com serviços em HTTP. Nunca no deploy
ARG ALLOW_INSECURE_UPSTREAMS

RUN test -n "$API_URL" -a -n "$INTRA_URL" || (echo "ERRO: informe --build-arg API_URL=https://... e --build-arg INTRA_URL=https://..." >&2; exit 1)

ENV API_URL=$API_URL
ENV INTRA_URL=$INTRA_URL
ENV ALLOW_INSECURE_UPSTREAMS=$ALLOW_INSECURE_UPSTREAMS

RUN npm run build

# Fora do desenvolvimento ninguém precisa de eslint, typescript e @types. O link file:packages/componentes continua valendo (packages/ vai junto)
RUN npm prune --omit=dev

# Etapa 2: rodar
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# Em tempo de execução API_URL e INTRA_URL precisam estar no ambiente do container

COPY --from=builder --chown=node:node /app/.next ./.next
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages ./packages
COPY --from=builder --chown=node:node /app/package.json ./package.json

# Sem root: o Next só precisa escrever em .next/cache
USER node

EXPOSE 3001

# Sem passar pelo npm: assim o Next é o PID 1 e recebe o SIGTERM do docker stop (o npm não o repassa e o container esperaria os 10 s)
CMD ["node_modules/.bin/next", "start", "-p", "3001"]
