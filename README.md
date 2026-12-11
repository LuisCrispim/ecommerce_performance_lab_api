# E-commerce Performance Lab API

API REST local para aulas de testes de performance com k6 e JMeter. A aplicação usa Node.js, Express e armazenamento exclusivamente em memória; não depende de banco de dados nem de serviços externos. Os dados iniciais são criados novamente a cada inicialização.

## Requisitos e instalação

- Node.js 18 ou superior e npm.

Na pasta do projeto:

```bash
npm install
npm start
```

O serviço inicia em `http://localhost:3000`. Para desenvolvimento com reinício automático: `npm run dev`.

## Usuário de demonstração e autenticação

Credenciais: `admin@ecommerce.local` / `123456`.

```bash
curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" -d '{"email":"admin@ecommerce.local","password":"123456"}'
```

A resposta inclui `token` e `user`. Envie o token nas rotas protegidas usando `Authorization: Bearer <token>`. Também é possível criar uma conta com `POST /auth/register`.

## Endpoints

| Método | Rota | Acesso |
|---|---|---|
| GET | `/status` | Público |
| POST | `/auth/register` | Público |
| POST | `/auth/login` | Público |
| GET | `/auth/me` | JWT |
| GET, POST | `/categories` | POST exige JWT |
| GET | `/categories/:id` | Público |
| GET, POST | `/products` | POST exige JWT |
| GET, PATCH, DELETE | `/products/:id` | PATCH/DELETE exigem JWT |
| GET | `/products/:id/stock` | Público |
| GET | `/search/products` | Público |
| GET, DELETE | `/cart` | JWT |
| POST | `/cart/items` | JWT |
| PATCH, DELETE | `/cart/items/:productId` | JWT |
| GET, POST | `/orders` | JWT |
| GET | `/orders/:id` | JWT |
| PATCH | `/orders/:id/status` | JWT |
| GET, PATCH | `/users/me` | JWT |

As listas de produtos aceitam `category`, `minPrice`, `maxPrice`, `search`, `page` e `limit`. A busca aceita `q`, `category`, `minPrice`, `maxPrice`, `page` e `limit`. `GET /orders` aceita filtro `status`.

## Exemplos

```bash
curl 'http://localhost:3000/products?category=Computers&minPrice=500&maxPrice=5000&page=1&limit=10'
curl 'http://localhost:3000/search/products?q=notebook&category=Computers&minPrice=1000&maxPrice=5000'
curl http://localhost:3000/status
curl http://localhost:3000/cart -H 'Authorization: Bearer SEU_TOKEN'
curl -X POST http://localhost:3000/cart/items -H 'Authorization: Bearer SEU_TOKEN' -H 'Content-Type: application/json' -d '{"productId":10,"quantity":2}'
curl -X POST http://localhost:3000/orders -H 'Authorization: Bearer SEU_TOKEN'
```

Exemplo de resposta paginada: `{"items":[{"id":1,"name":"Notebook Pro 15 1","categoryId":1,"price":49.9,"stock":20,"createdAt":"..."}],"page":1,"limit":10,"total":100,"totalPages":10}`. Um pedido contém `id`, `userId`, `items`, `total`, `status` e `createdAt`.

## Swagger / OpenAPI

Abra [http://localhost:3000/api-docs](http://localhost:3000/api-docs). A especificação JSON fica em `/api-docs/openapi.json`. No Swagger UI, use **Authorize** e informe o JWT para explorar rotas protegidas.

## Testes automatizados

```bash
npm test
```

Os testes usam Jest e Supertest e executam localmente sem serviços externos.

## Testes de performance com k6

Os cenários ficam em `performance/k6/` e exercitam o cadastro de clientes, a listagem e busca de produtos e uma rota protegida. A API precisa estar iniciada com `npm start` em outro terminal; instale o k6 seguindo as instruções oficiais para seu sistema operacional.

### Executar os modelos de carga

Na raiz do projeto:

```bash
k6 run performance/k6/closed-model.js
k6 run performance/k6/open-model.js
```

O modelo fechado usa `ramping-vus`: por padrão, sobe de 0 para 5 VUs em 15 segundos, mantém a carga por 30 segundos e reduz até 0 em 15 segundos. O modelo aberto usa `constant-arrival-rate`: inicia 2 iterações por segundo por 30 segundos, independentemente do tempo de resposta. Cada iteração representa um fluxo de negócio com quatro requests e três pausas de think time; portanto, `RATE` mede fluxos iniciados por segundo, não requests individuais.

Os principais parâmetros podem ser definidos com `--env NOME=valor`:

| Variável | Padrão | Uso |
|---|---:|---|
| `BASE_URL` | `http://localhost:3000` | URL base da API |
| `API_USER_EMAIL` | `admin@ecommerce.local` | Usuário usado no `setup()` |
| `API_USER_PASSWORD` | `123456` | Senha usada no `setup()` |
| `THINK_TIME` | `1` | Pausa em segundos entre ações do fluxo |
| `TARGET_VUS` | `5` | VUs-alvo do modelo fechado |
| `RAMP_UP`, `HOLD`, `RAMP_DOWN` | `15s`, `30s`, `15s` | Durações dos estágios do modelo fechado |
| `RATE` | `2` | Iterações iniciadas por segundo no modelo aberto |
| `DURATION` | `30s` | Duração do modelo aberto |
| `PREALLOCATED_VUS`, `MAX_VUS` | `10`, `30` | VUs pré-alocados e limite do modelo aberto |

Exemplos com parâmetros personalizados:

```bash
k6 run --env TARGET_VUS=10 --env RAMP_UP=20s --env HOLD=60s --env RAMP_DOWN=20s performance/k6/closed-model.js
k6 run --env RATE=5 --env DURATION=60s --env THINK_TIME=0.5 performance/k6/open-model.js
```

### Conceitos do desafio aplicados

| Conceito | Aplicação |
|---|---|
| Ramp-up e ramp-down | `closed-model.js` declara os estágios `RAMP_UP`, `HOLD` e `RAMP_DOWN` no executor `ramping-vus`. |
| Think time | `lib/flow.js` chama `sleep(THINK_TIME)` entre as ações; o valor pode ser configurado pelo ambiente. |
| Checks | Os scripts verificam status, conteúdo da resposta, cadastro criado, email gerado e acesso autenticado usando `check()`. |
| Thresholds | Os dois cenários definem limites para falhas HTTP, p95 de duração, sucesso de cadastros e duração do fluxo. |
| Dados únicos para cadastro | Cada iteração gera um email com timestamp, VU, número da iteração e sufixo aleatório antes de chamar `POST /auth/register`. |
| Reaproveitamento de resposta | `setup()` autentica uma vez; o JWT retornado é repassado aos VUs e reutilizado no cabeçalho Bearer de `GET /auth/me`. |
| Variáveis de ambiente | URL, credenciais, think time e parâmetros de carga são lidos de `__ENV`; exemplos de configuração estão acima. |
| Massa externa e SharedArray | `data/search-cases.json` contém casos de busca e é carregado uma vez com `SharedArray` em `lib/flow.js`. |
| `setup()` | Ambos os scripts exportam `setup()`, que obtém o token antes do início das iterações. |
| Métricas customizadas | `created_users` (Counter), `registration_success_rate` (Rate) e `business_flow_duration` (Trend) são definidas em `lib/flow.js`. |
| Modelo fechado | `closed-model.js` controla a quantidade de VUs simultâneos usando `ramping-vus`. |
| Modelo aberto | `open-model.js` agenda iterações por taxa usando `constant-arrival-rate`. |
| Modularização | Configurações de carga ficam em arquivos separados; autenticação, dados compartilhados e fluxo de negócio são reutilizados de `lib/flow.js`. |

### Gerar o dashboard HTML

Com a API em execução, o comando abaixo executa o modelo fechado e exporta um dashboard HTML autocontido para `performance/results/k6-dashboard.html`. A pasta já contém o dashboard da execução entregue com este projeto.

O dashboard entregue registra uma execução local do modelo fechado com 2 VUs, ramp-up de 5 segundos, permanência de 20 segundos, ramp-down de 5 segundos e think time de 0,1 segundo. É uma execução demonstrativa para o trabalho, não um ensaio de capacidade em produção.

PowerShell:

```powershell
$env:K6_WEB_DASHBOARD = "true"
$env:K6_WEB_DASHBOARD_EXPORT = "performance/results/k6-dashboard.html"
$env:K6_WEB_DASHBOARD_OPEN = "false"
k6 run performance/k6/closed-model.js
Remove-Item Env:K6_WEB_DASHBOARD, Env:K6_WEB_DASHBOARD_EXPORT, Env:K6_WEB_DASHBOARD_OPEN
```

Para exportar um dashboard do modelo aberto, substitua o arquivo do script por `performance/k6/open-model.js`. Uma execução com threshold reprovado ainda gera o relatório; verifique os resultados do k6 e as condições da API ao interpretar o dashboard.
