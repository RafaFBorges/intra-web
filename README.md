# intra-web

Painel do **intra** (coletor de logs do minhasContas) para o suporte. Quem tem papel `SUPPORT`, `ADMIN` ou `SYSTEM` entra com o mesmo usuário e
senha da API, pede os logs de um usuário por um período, acompanha o pedido e baixa os arquivos (um a um ou tudo em um zip).

Next.js 15 + TypeScript, com um BFF no mesmo molde do `minhasContas-Web`: o navegador só fala com o `/api` do próprio Next; é o servidor do Next
que chama a API e o intra. Os tokens ficam em cookies `HttpOnly` e nunca chegam ao JavaScript da página.

## Como funciona

| Tela | O que faz |
| --- | --- |
| `/` | Login. Usuário sem papel de suporte é recusado (403) e a sessão aberta na API é encerrada |
| `/requests` | Formulário de novo pedido (usuário + período) e lista dos pedidos recentes (atualiza a cada 30 s); avisa quando o navegador do usuário não conseguiu ler os logs |
| `/requests/{id}` | Situação do pedido, arquivos recebidos, download individual e zip (atualiza a cada 15 s enquanto pendente); mostra o motivo e a hora em que o navegador do usuário avisou que não conseguiu ler os logs |

Rotas do BFF (`src/app/api`):

- `auth/login`, `auth/logout`, `auth/session`: login na API, cookies de sessão, renovação automática do token.
- `intra/[...path]`: proxy com **lista de permissões** para o intra. Só passam `GET/POST requests`, `GET requests/{id}/files`,
  `GET requests/{id}/files/{fileId}` e `GET requests/{id}/download`. Todo o resto responde 404/405. Os downloads são repassados em *stream*.
  Se o token expirou (401), renova e repete uma vez.
- Toda requisição que muda estado confere `Origin` (mesma origem).

Cookies: `iw_at`, `iw_rt` (HttpOnly) e `iw_user` (papéis, legível pelo middleware). Os nomes são diferentes dos do `minhasContas-Web` porque
cookies não são isolados por porta em `localhost`.

## Variáveis de ambiente

| Variável | Para quê | Padrão em desenvolvimento |
| --- | --- | --- |
| `API_URL` | API do minhasContas (login, renovação de token) | `http://localhost:8080/` |
| `INTRA_URL` | intra (pedidos e arquivos) | `http://localhost:8081/` |
| `ALLOW_INSECURE_UPSTREAMS=1` | aceita `API_URL`/`INTRA_URL` sem https no build/start de produção. **Só para testar localmente** | — |

Em produção as duas URLs são obrigatórias e precisam ser `https://` (o build e o servidor recusam o contrário). Elas são lidas em tempo de
execução, nunca vão para o bundle do navegador.

## Rodando

```bash
npm install
npm run dev          # http://localhost:3001
npm run lint
npx tsc --noEmit
```

Com a API (8080) e o intra (8081) no ar, entre com o usuário administrador criado na API (`ADMIN_USER`/`ADMIN_PASSWORD`).

Build de produção local, com serviços em HTTP:

```bash
ALLOW_INSECURE_UPSTREAMS=1 API_URL=http://localhost:8080/ INTRA_URL=http://localhost:8081/ npm run build
ALLOW_INSECURE_UPSTREAMS=1 API_URL=http://localhost:8080/ INTRA_URL=http://localhost:8081/ npm start
```

Docker:

```bash
docker build --build-arg API_URL=https://api.exemplo.com/ --build-arg INTRA_URL=https://intra.exemplo.com/ -t intra-web .
docker run -p 3001:3001 -e API_URL=https://api.exemplo.com/ -e INTRA_URL=https://intra.exemplo.com/ intra-web
```

## Componentes e fonte

`packages/componentes` é uma **cópia** do pacote `@rafafborges/componentes` do `minhasContas-Web`, e não um submódulo: o código é daqui e pode
ser alterado livremente para o que o intra-web precisar. Mudanças feitas lá não chegam aqui sozinhas (e vice-versa).

A fonte é a variável CSS `--font-sans`, definida em `src/app/globals.css`. Para trocar a fonte, carregue a nova no `src/app/layout.tsx` (por
exemplo com `next/font`) e aponte `--font-sans` para ela, ou apenas mude o valor em `globals.css`.

## Limitações conhecidas

- O intra não tem `GET /requests/{id}`; a tela de detalhe encontra o pedido na lista dos 100 mais recentes. Pedidos mais antigos que isso
  precisam de uma rota nova no intra.
- Textos fixos em português (sem tradução).
- O destino que o intra envia ao usuário (ticket/URL de upload) não é travado a uma origem do intra na configuração do Web; isso fica para o deploy
  do intra.
