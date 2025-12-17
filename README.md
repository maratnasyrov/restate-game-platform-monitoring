# Services gRPC - Full Stack

Полный стек приложения с мониторингом: Game Server, Integration, Restate Workflow + OpenTelemetry, Prometheus, Loki, Grafana.

## Архитектура

```
                   ┌────────────────────────┐
                   │   Web Client + Gateway │
                   │     (Standalone)       │
                   │      HTTPS :3333       │
                   └───────────┬────────────┘
                               │ Proxy
                               ▼
┌─────────────────────────────────────────────────────────────┐
│                     Application Services                     │
│                      (Docker Compose)                        │
├─────────────────────────────────────────────────────────────┤
│  game-server (gRPC :50051)                                   │
│  integration (gRPC :50052)                                   │
│  restate-workflow (HTTP/2 :9080) ──> OTEL Collector         │
│  restate-dev (Ingress :8080, Admin :9070) ◄─── Gateway      │
└─────────────────────────────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                     Monitoring Stack                         │
│                      (Docker Compose)                        │
├─────────────────────────────────────────────────────────────┤
│  OTEL Collector (:4318, :4317) ──> Prometheus (:9090)       │
│  Promtail ──> Loki (:3100)                                   │
│  Grafana (:3000) ──> Prometheus + Loki                       │
└─────────────────────────────────────────────────────────────┘
```

## Быстрый старт

### Полный workflow запуска

```bash
# 1. Перейти в директорию проекта
cd /Users/marat/dev/pinko/services-grpc

# 2. Запустить все сервисы в Docker
docker-compose up -d --build

# 3. Дождаться запуска (5-10 секунд)
sleep 8

# 4. Зарегистрировать workflow в Restate
curl -X POST http://localhost:9070/deployments \
  -H "Content-Type: application/json" \
  -d '{"uri": "http://restate-workflow:9080"}'

# 5. В отдельном терминале запустить веб-клиент
cd client
pnpm install  # только первый раз
npx tsx watch server.ts
```

**Готово!** Откройте https://localhost:3333 в браузере.

### 1. Сборка и запуск всех сервисов (Docker)

```bash
cd /Users/marat/dev/pinko/services-grpc

# Сборка образов
docker-compose build

# Запуск всего стека
docker-compose up -d

# Просмотр логов
docker-compose logs -f
```

### 2. Проверка здоровья сервисов

```bash
# Проверить все запущенные контейнеры
docker-compose ps

# Проверить логи конкретного сервиса
docker-compose logs -f restate-workflow
docker-compose logs -f game-server
```

### 3. Регистрация Restate Workflow в Restate Server

После запуска нужно зарегистрировать workflow сервис:

```bash
curl -X POST http://localhost:9070/deployments \
  -H "Content-Type: application/json" \
  -d '{
    "uri": "http://restate-workflow:9080"
  }'
```

Проверка регистрации:

```bash
curl http://localhost:9070/services | jq
```

### 4. Тестирование workflow

Создайте сессию:

```bash
curl -X POST http://localhost:8080/sessionObject/session-001/create \
  -H "Content-Type: application/json" \
  -d '{"playerId":"player-123","initialBalance":10000}'
```

Запустите bet workflow:

```bash
curl -X POST http://localhost:8080/betWorkflow/session-001/run/send \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId":"session-001",
    "playerId":"player-123",
    "betAmount":100
  }'
```

## Запуск веб-клиента (отдельно от Docker)

Веб-клиент запускается отдельно от Docker Compose и подключается к Restate через localhost:8080.

### Требования

- Node.js 22+
- pnpm

### Установка и запуск

```bash
cd client

# Установка зависимостей
pnpm install

# Запуск HTTPS сервера с hot-reload
npx tsx watch server.ts

# Или через npm script
pnpm run server
```

### Доступ к клиенту

- **URL**: https://localhost:3333
- **Сертификат**: самоподписанный (примите в браузере)

### Особенности клиента

1. **HTTPS с самоподписанным сертификатом**

   - Файлы: `localhost-cert.pem`, `localhost-key.pem`
   - При первом открытии браузер предупредит о небезопасном соединении - нажмите "Продолжить"

2. **Подключение к Restate**

   - Клиент обращается к `http://localhost:8080` (Restate Ingress из Docker)
   - Убедитесь, что Docker Compose запущен

3. **Express сервер с Gateway функциями**

   - Сервер на порту 3333 раздает статику из `public/`
   - Проксирует запросы к Restate API через собственные эндпоинты
   - Позволяет добавлять middleware для аутентификации, логирования и т.д.

4. **Hot Reload**

   - `tsx watch` автоматически перезапускает сервер при изменении `server.ts`
   - Для изменений в `public/` просто обновите страницу в браузере

5. **Проверка подключения**
   ```bash
   # Проверьте, что Restate доступен
   curl http://localhost:8080/restate/health
   ```

### Структура клиента

```
client/
├── public/
│   ├── index.html       # UI клиента
│   ├── app.js          # Логика клиента
│   └── styles.css      # Стили
├── server.ts           # Express HTTPS сервер (Gateway + статика)
├── localhost-cert.pem  # SSL сертификат
├── localhost-key.pem   # SSL ключ
├── tsconfig.json       # TypeScript конфигурация
└── package.json
```

### Разработка клиента

```bash
cd client

# Запуск с автоматическим перезапуском
npx tsx watch server.ts

# Редактируйте файлы:
# - server.ts автоматически перезапустит сервер
# - public/* требуют обновления страницы в браузере
```

## 5. Доступ к мониторингу

- **Grafana**: http://localhost:3000 (admin/admin)
  - Dashboard: "Restate Workflow Monitoring"
- **Prometheus**: http://localhost:9090
- **Loki**: http://localhost:3100
- **Restate Admin**: http://localhost:9070

## Управление

### Остановка всех сервисов

```bash
docker-compose down
```

### Остановка с удалением volumes

```bash
docker-compose down -v
```

### Перезапуск конкретного сервиса

```bash
docker-compose restart restate-workflow
```

### Просмотр метрик в реальном времени

```bash
# CPU & Memory
docker stats

# Логи всех сервисов
docker-compose logs -f --tail=100
```

## Порты

| Сервис                            | Порт  | Описание                | Где запускается    |
| --------------------------------- | ----- | ----------------------- | ------------------ |
| **Application Services (Docker)** |
| game-server                       | 50051 | gRPC API                | Docker Compose     |
| integration                       | 50052 | gRPC API                | Docker Compose     |
| restate-workflow                  | 9080  | HTTP/2 Restate endpoint | Docker Compose     |
| restate-dev                       | 8080  | Restate Ingress         | Docker Compose     |
| restate-dev                       | 9070  | Restate Admin API       | Docker Compose     |
| restate-dev                       | 9071  | Restate Metrics         | Docker Compose     |
| **Monitoring Stack (Docker)**     |
| otel-collector                    | 4318  | OTLP HTTP receiver      | Docker Compose     |
| otel-collector                    | 4317  | OTLP gRPC receiver      | Docker Compose     |
| otel-collector                    | 8889  | Prometheus exporter     | Docker Compose     |
| prometheus                        | 9090  | Prometheus UI           | Docker Compose     |
| loki                              | 3100  | Loki API                | Docker Compose     |
| grafana                           | 3000  | Grafana UI              | Docker Compose     |
| **Client (Standalone)**           |
| client                            | 3333  | HTTPS Web UI            | Локально (npx tsx) |

## Структура проекта

```
services-grpc/
├── docker-compose.yml              # Оркестрация всех сервисов
├── monitoring/                     # Конфигурации мониторинга
│   ├── otel-collector-config.yaml # OpenTelemetry Collector
│   ├── prometheus.yml             # Prometheus scrape config
│   ├── promtail-config.yaml       # Promtail log collection
│   ├── grafana-datasources.yml    # Grafana datasources
│   ├── grafana-dashboards.yml     # Dashboard provisioning
│   └── grafana-dashboard.json     # Restate dashboard
├── game-server/                    # gRPC Game Server
│   ├── Dockerfile
│   ├── index.ts
│   ├── game-logic.ts
│   ├── proto/
│   └── logs/                      # Winston JSON logs
├── integration/                    # gRPC Integration Service
│   ├── Dockerfile
│   ├── index.ts
│   ├── integration-logic.ts
│   ├── proto/
│   └── logs/
├── restate/                        # Restate Workflow Service
│   ├── Dockerfile
│   ├── index.ts                   # Workflow definitions
│   ├── grpc-clients.ts            # gRPC client setup
│   ├── logger.ts                  # Winston logger
│   ├── telemetry/                 # OpenTelemetry setup
│   │   ├── telemetry.ts          # SDK initialization
│   │   └── metrics.ts            # Custom metrics
│   ├── generated/                 # Protobuf generated files
│   ├── proto/
│   └── logs/
├── client/                         # Web Client (standalone)
│   ├── public/
│   │   ├── index.html
│   │   ├── app.js
│   │   └── styles.css
│   ├── server.ts                  # HTTPS dev server
│   ├── vite.config.ts
│   ├── localhost-cert.pem         # SSL certificate
│   └── localhost-key.pem          # SSL key
└── k8s/                           # Kubernetes manifests (optional)
    ├── namespace.yaml
    ├── configmaps/
    └── deployments/
```

## Структура логов

Логи всех сервисов собираются Promtail и отправляются в Loki:

```
services-grpc/
├── game-server/logs/
│   ├── combined.log
│   └── error.log
├── integration/logs/
│   ├── combined.log
│   └── error.log
└── restate/logs/
    ├── combined.log
    └── error.log
```

## Метрики

### Системные метрики (автоматические)

- CPU: `restate_process_cpu_time_seconds_total`, `restate_system_cpu_time_seconds_total`
- Memory: `restate_process_memory_usage`, `restate_system_memory_usage`
- Network: `restate_system_network_io_total`

### Бизнес-метрики (кастомные)

- Workflows: `bet_workflow_total`, `bet_workflow_success_total`, `bet_workflow_failure_total`
- Rounds: `rounds_total`
- Duration: `workflow_duration_bucket` (histogram)
- Amounts: `bet_amount`, `win_amount` (histograms)
- Compensations: `compensation_executed_total`
- Balance: `session_balance` (gauge)

## Troubleshooting

### Метрики не появляются в Prometheus

1. Проверьте, что workflow выполняются:

```bash
curl http://localhost:9070/services
```

2. Проверьте логи OTEL Collector:

```bash
docker-compose logs otel-collector | grep bet_workflow
```

3. Убедитесь, что сервисы в одной сети:

```bash
docker network inspect services-grpc_app-network
```

### Логи не появляются в Loki

1. Проверьте Promtail:

```bash
docker-compose logs promtail
```

2. Проверьте метрики Loki:

```bash
curl http://localhost:3100/metrics | grep loki_distributor_lines_received
```

### Restate Workflow не может обратиться к game-server

1. Проверьте переменные окружения:

```bash
docker-compose exec restate-workflow env | grep GAME_SERVER
```

2. Проверьте доступность:

```bash
docker-compose exec restate-workflow nc -zv game-server 50051
```

### Клиент не может подключиться к Restate

1. Убедитесь, что Docker Compose запущен:

```bash
docker-compose ps | grep restate-dev
```

2. Проверьте доступность Restate Ingress:

```bash
curl http://localhost:8080/restate/health
```

3. Проверьте, что клиент использует правильный URL:

   - В браузере откройте DevTools → Network
   - Запросы должны идти на `http://localhost:8080`

4. Проверьте, что клиент запущен:

```bash
# Должен быть запущен tsx watch
ps aux | grep "tsx watch"

# Проверьте логи в терминале где запустили клиент
```

### Ошибка SSL сертификата в браузере

Это нормально для self-signed сертификата. Действия:

**Chrome/Edge:**

1. Нажмите "Advanced" / "Дополнительно"
2. Нажмите "Proceed to localhost (unsafe)" / "Перейти на localhost"

**Firefox:**

1. Нажмите "Advanced" / "Дополнительно"
2. Нажмите "Accept the Risk and Continue" / "Принять риск и продолжить"

**Safari:**

1. Нажмите "Show Details" / "Показать детали"
2. Нажмите "visit this website" / "посетить этот сайт"

## Разработка

### Разработка с Docker сервисами

При изменении кода сервисов (game-server, integration, restate-workflow):

```bash
# Пересобрать и перезапустить конкретный сервис
docker-compose build restate-workflow
docker-compose up -d restate-workflow

# Пересобрать все сервисы
docker-compose build

# Перезапустить без пересборки
docker-compose restart restate-workflow
```

### Разработка клиента

Клиент поддерживает hot-reload через `tsx watch`:

```bash
cd client

# Запуск с автоматическим перезапуском
npx tsx watch server.ts

# При изменении server.ts - автоматический перезапуск
# При изменении public/* - обновите страницу в браузере (F5)
```

### Локальная разработка без Docker

Если хотите запустить сервисы локально (без Docker):

```bash
# Терминал 1: Game Server
cd game-server
pnpm install
pnpm dev

# Терминал 2: Integration
cd integration
pnpm install
pnpm dev

# Терминал 3: Restate Workflow
cd restate
pnpm install
pnpm dev

# Терминал 4: Restate Dev Server
docker run -d --name restate-dev \
  --network host \
  docker.restate.dev/restatedev/restate:latest

# Терминал 5: Client
cd client
npx tsx watch server.ts
```

**Примечание:** При локальной разработке без Docker мониторинг будет недоступен.

### Пересборка одного сервиса

```bash
docker-compose build restate-workflow
docker-compose up -d restate-workflow
```

### Просмотр переменных окружения

```bash
docker-compose config
```

### Очистка всего

```bash
docker-compose down -v --rmi all
```
