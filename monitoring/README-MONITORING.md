# 📊 Мониторинг и Логи Restate Workflow

Полное руководство по настройке мониторинга метрик и логов с использованием OpenTelemetry, Prometheus, Loki и Grafana.

---

## 🎯 Архитектура

```
┌─────────────────────────────────────────────────────────────────┐
│                    Restate Workflow Service                      │
│  ┌──────────────────────┐        ┌───────────────────────┐     │
│  │  Metrics + Traces    │        │   Logs (winston)      │     │
│  │  (OpenTelemetry SDK) │        │   → logs/*.log        │     │
│  └──────────┬───────────┘        └───────────┬───────────┘     │
└─────────────┼──────────────────────────────┼─────────────────────┘
              │                                │
              ↓                                ↓
   ┌──────────────────────┐          ┌──────────────────┐
   │ OpenTelemetry        │          │    Promtail      │
   │ Collector            │          │  (Log Collector) │
   │ :4318, :4317, :8889  │          └────────┬─────────┘
   └──────────┬───────────┘                   │
              │                                │
              ↓                                ↓
   ┌──────────────────────┐          ┌──────────────────┐
   │    Prometheus        │          │      Loki        │
   │  (Metrics Storage)   │          │  (Logs Storage)  │
   │       :9090          │          │      :3100       │
   └──────────┬───────────┘          └────────┬─────────┘
              │                                │
              └────────────┬───────────────────┘
                           ↓
                  ┌─────────────────┐
                  │    Grafana      │
                  │  (Visualization)│
                  │      :3000      │
                  └─────────────────┘
```

---

## 🚀 Быстрый старт (5 минут)

### 1️⃣ Запустить мониторинг

```bash
cd /Users/marat/dev/pinko/services-grpc/restate
docker-compose -f docker-compose.monitoring.yml up -d
```

Это запустит:

- ✅ **OpenTelemetry Collector** - приём метрик/трейсов
- ✅ **Prometheus** - хранение метрик
- ✅ **Loki** - хранение логов
- ✅ **Promtail** - сбор логов из файлов
- ✅ **Grafana** - визуализация

### 2️⃣ Запустить сервис

```bash
# Запуск с автоматической отправкой метрик
pnpm start:dev
```

Сервис автоматически определит endpoint:

- Локально: `http://localhost:4318`
- В Docker: `http://host.docker.internal:4318`

### 3️⃣ Открыть Grafana

🌐 **URL**: http://localhost:3000  
👤 **Логин**: `admin`  
🔑 **Пароль**: `admin`

---

## 📊 Просмотр метрик

### Вариант 1: Готовый Dashboard

1. Перейти в **Dashboards** → **Browse**
2. Открыть **"Restate Workflow Monitoring"**
3. Увидите 10 панелей:
   - 📈 Workflow Rate (общий/успешный/неудачный)
   - ✅ Success Rate (% успешных)
   - 🔢 Total Rounds
   - ⏱️ Workflow Duration (P50/P95/P99)
   - 💰 Average Bet/Win Amount
   - 🖥️ CPU Usage (process/system)
   - 💾 Memory Usage
   - ♻️ Compensations (success/failed)
   - 🌐 Network I/O + errors
   - 📊 Session Balance Distribution

### Вариант 2: Prometheus UI

🌐 **URL**: http://localhost:9090

Примеры запросов:

```promql
# Количество workflow в секунду
rate(bet_workflow_total[1m])

# Success rate
rate(bet_workflow_success_total[1m]) / rate(bet_workflow_total[1m])

# P95 длительность workflow
histogram_quantile(0.95, rate(workflow_duration_bucket[5m]))

# Средняя сумма ставки
rate(bet_amount_sum[1m]) / rate(bet_amount_count[1m])
```

### Вариант 3: Explore в Grafana

1. Кликнуть на иконку **компаса** слева (Explore)
2. Выбрать **Prometheus**
3. Ввести любой PromQL запрос выше

---

## 📝 Просмотр логов

### Вариант 1: Explore (быстрый)

1. **Explore** → выбрать **Loki**
2. Ввести LogQL запрос:

```logql
# Все логи сервиса
{service="restate-workflow"}

# Только ошибки
{service="restate-workflow", level="error"}

# Поиск по тексту
{service="restate-workflow"} |= "bet"

# Исключить текст
{service="restate-workflow"} != "health"

# Последние 100 строк
{service="restate-workflow"} | tail 100
```

3. Нажать **Run query**

### Вариант 2: Создать панель логов в Dashboard

1. **Dashboards** → **New** → **New Dashboard**
2. **Add visualization**
3. Тип панели: **Logs**
4. Datasource: **Loki**
5. Запрос: `{service="restate-workflow"}`

### Полезные LogQL запросы

```logql
# Фильтрация по уровню
{service="restate-workflow", level="info"}
{service="restate-workflow", level="error"}
{service="restate-workflow", level="warn"}

# Регулярные выражения
{service="restate-workflow"} |~ "bet.*workflow"

# Агрегация - количество логов в секунду
rate({service="restate-workflow"}[1m])

# Количество ошибок в секунду
rate({service="restate-workflow", level="error"}[1m])

# Парсинг JSON (winston пишет JSON)
{service="restate-workflow"} | json | line_format "{{.message}}"
```

---

## 🎛️ Собираемые метрики

### Бизнес-метрики

| Метрика                      | Тип       | Описание                   |
| ---------------------------- | --------- | -------------------------- |
| `bet_workflow_total`         | Counter   | Общее количество workflow  |
| `bet_workflow_success_total` | Counter   | Успешные workflow          |
| `bet_workflow_failure_total` | Counter   | Неудачные workflow         |
| `workflow_duration`          | Histogram | Длительность workflow (ms) |
| `bet_amount`                 | Histogram | Размер ставки              |
| `win_amount`                 | Histogram | Размер выигрыша            |
| `balance_distribution`       | Histogram | Распределение балансов     |
| `total_rounds_counter`       | Counter   | Общее количество раундов   |
| `compensation_success_total` | Counter   | Успешные компенсации       |
| `compensation_failure_total` | Counter   | Неудачные компенсации      |

### Системные метрики (Host Metrics)

- **CPU**: `system.cpu.utilization`, `process.cpu.utilization`
- **Memory**: `system.memory.usage`, `process.runtime.nodejs.memory.heap.used`
- **Network**: `system.network.io`, `system.network.errors`, `system.network.dropped`

---

## 🔧 Конфигурация

### Структура файлов

```
services-grpc/restate/
├── docker-compose.monitoring.yml   # Запуск всего стека
├── otel-collector-config.yaml      # Конфиг OpenTelemetry
├── prometheus.yml                  # Конфиг Prometheus
├── promtail-config.yaml           # Конфиг сбора логов
├── grafana-datasources.yml        # Автоконфиг Prometheus + Loki
├── grafana-dashboards.yml         # Автопровижн дашбордов
├── grafana-dashboard.json         # Готовый дашборд
├── telemetry.ts                   # Инициализация OpenTelemetry
├── metrics.ts                     # Определение метрик
├── logger.ts                      # Winston logger
└── index.ts                       # Использование метрик
```

### Переменные окружения

```bash
# OpenTelemetry endpoint (автоопределение)
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318

# Уровень логирования
LOG_LEVEL=info

# Окружение
NODE_ENV=development

# Для Docker контейнера (автоматически)
DOCKER_CONTAINER=true
```

---

## 🛠️ Troubleshooting

### Метрики не появляются

**1. Проверить что сервис запущен:**

```bash
curl http://localhost:9080/health
```

**2. Проверить OTel Collector:**

```bash
docker logs otel-collector
curl http://localhost:8889/metrics
```

**3. Проверить Prometheus:**

```bash
curl http://localhost:9090/api/v1/targets
```

Должен быть target `otel-collector` в состоянии `UP`

**4. Проверить Grafana datasource:**

- Settings → Data Sources → Prometheus → **Save & Test**

### Логи не появляются

**1. Проверить файлы логов:**

```bash
ls -lh logs/
tail -f logs/combined.log
```

**2. Проверить Promtail:**

```bash
docker logs promtail
```

**3. Проверить Loki:**

```bash
curl http://localhost:3100/ready
curl http://localhost:3100/metrics
```

**4. Сбросить позицию чтения Promtail:**

```bash
docker exec promtail rm -f /tmp/positions.yaml
docker restart promtail
```

**5. Проверить Grafana datasource:**

- Settings → Data Sources → Loki → **Save & Test**

### Dashboard пустой

**1. Проверить временной диапазон:**

- Убедитесь что выбран правильный период (Last 6 hours)

**2. Проверить переменные dashboard:**

- Job должен быть выбран

**3. Сгенерировать нагрузку:**

```bash
# Создайте несколько workflow для появления метрик
curl -X POST http://localhost:9080/...
```

---

## 📦 Использование в коде

### Запись метрик

```typescript
import {
  betWorkflowCounter,
  betWorkflowSuccessCounter,
  workflowDurationHistogram,
  betAmountHistogram,
} from './metrics.js';

// В начале workflow
const startTime = Date.now();
betWorkflowCounter.add(1, { sessionId });

// При успехе
betWorkflowSuccessCounter.add(1, { sessionId });
const duration = Date.now() - startTime;
workflowDurationHistogram.record(duration, { sessionId });

// Запись суммы ставки
betAmountHistogram.record(betAmount, { sessionId });
```

### Запись логов

```typescript
import logger from './logger.js';

// Разные уровни
logger.info('Workflow started', { sessionId, betAmount });
logger.warn('Balance low', { sessionId, balance });
logger.error('Workflow failed', { sessionId, error: err.message });

// С дополнительными данными
logger.info('Round completed', {
  sessionId,
  round: roundNumber,
  bet: betAmount,
  win: winAmount,
});
```

---

## 🎨 Кастомизация Dashboard

### Добавить новую панель

1. **Edit Dashboard** (иконка шестерёнки)
2. **Add** → **Visualization**
3. Выбрать тип: **Graph**, **Stat**, **Gauge**, **Logs** и т.д.
4. Ввести PromQL/LogQL запрос
5. **Apply**

### Экспортировать Dashboard

```bash
# Сохранить в файл
curl http://localhost:3000/api/dashboards/uid/YOUR_UID \
  -u admin:admin > my-dashboard.json

# Импортировать
# Dashboards → Import → Upload JSON file
```

---

## 🔄 Обновление стека

```bash
# Остановить все контейнеры
docker-compose -f docker-compose.monitoring.yml down

# Удалить старые volumes (опционально)
docker volume rm restate_prometheus_data restate_grafana_data restate_loki_data

# Обновить образы
docker-compose -f docker-compose.monitoring.yml pull

# Запустить заново
docker-compose -f docker-compose.monitoring.yml up -d
```

---

## 📚 Полезные ссылки

- [OpenTelemetry Docs](https://opentelemetry.io/docs/)
- [Prometheus Query Language](https://prometheus.io/docs/prometheus/latest/querying/basics/)
- [LogQL: Log Query Language](https://grafana.com/docs/loki/latest/logql/)
- [Grafana Dashboards](https://grafana.com/docs/grafana/latest/dashboards/)
- [Winston Logger](https://github.com/winstonjs/winston)

---

## 📝 Retention (хранение данных)

### Prometheus

- **По умолчанию**: 15 дней
- **Изменить**: в `prometheus.yml` добавить `--storage.tsdb.retention.time=30d`

### Loki

- **В памяти**: 3 часа
- **На диске**: 30 дней
- **Изменить**: создать custom Loki config

### Логи winston

- **Файлы**: 5 файлов по 10MB = 50MB максимум
- **Изменить**: в `logger.ts` параметры `maxsize` и `maxFiles`

---

## ✅ Checklist для production

- [ ] Настроить retention для метрик (Prometheus)
- [ ] Настроить retention для логов (Loki)
- [ ] Добавить alerting в Grafana
- [ ] Настроить HTTPS для Grafana
- [ ] Изменить пароль admin в Grafana
- [ ] Настроить backup volumes (prometheus_data, grafana_data, loki_data)
- [ ] Добавить resource limits в docker-compose
- [ ] Настроить log rotation для winston
- [ ] Добавить health checks в docker-compose
- [ ] Настроить мониторинг самого стека мониторинга

---

**Версия**: 1.0.0  
**Последнее обновление**: 16 декабря 2024  
**Автор**: Restate Team
