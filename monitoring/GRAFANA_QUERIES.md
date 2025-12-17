# Grafana Dashboard Query Patterns

## Правила работы с Histogram метриками в Prometheus/Grafana

### 1. Histogram Quantiles (P50, P95, P99)

**Правильный синтаксис:**

```promql
histogram_quantile(0.50, sum by (le) (rate(metric_bucket{filters}[5m])))
```

**Важные моменты:**

- `sum by (le)` должен идти **ВНУТРИ**, сразу после `sum`
- `rate()` применяется к `_bucket` метрике
- Временное окно `[5m]` должно быть достаточным для сбора данных
- `le` (less or equal) - обязательный label для bucket'ов

**Пример для workflow duration:**

```promql
# P50 (медиана)
histogram_quantile(0.50, sum by (le) (rate(restate_workflow_duration_milliseconds_bucket{service="restate-workflow"}[5m])))

# P95
histogram_quantile(0.95, sum by (le) (rate(restate_workflow_duration_milliseconds_bucket{service="restate-workflow"}[5m])))

# P99
histogram_quantile(0.99, sum by (le) (rate(restate_workflow_duration_milliseconds_bucket{service="restate-workflow"}[5m])))
```

### 2. Histogram Average Values

Для расчета среднего значения из histogram используется формула:

```promql
sum(rate(metric_sum{filters}[5m])) / sum(rate(metric_count{filters}[5m]))
```

**Почему sum() снаружи:**

- Агрегирует все time series перед делением
- Предотвращает деление на ноль для отдельных series
- Дает правильное глобальное среднее

**Примеры:**

```promql
# Average bet amount
sum(rate(restate_bet_amount_currency_sum{service="restate-workflow"}[5m])) /
sum(rate(restate_bet_amount_currency_count{service="restate-workflow"}[5m]))

# Average win amount
sum(rate(restate_win_amount_currency_sum{service="restate-workflow"}[5m])) /
sum(rate(restate_win_amount_currency_count{service="restate-workflow"}[5m]))

# Average session balance
sum(rate(restate_session_balance_currency_sum{service="restate-workflow"}[5m])) /
sum(rate(restate_session_balance_currency_count{service="restate-workflow"}[5m]))
```

### 3. Counter Rate

Для простых счетчиков (counters):

```promql
rate(metric_total{filters}[5m])
```

**Примеры:**

```promql
# Workflow rate
rate(restate_bet_workflow_total{service="restate-workflow"}[5m])

# Success rate
rate(restate_bet_workflow_success_total{service="restate-workflow"}[5m])

# Failure rate
rate(restate_bet_workflow_failure_total{service="restate-workflow"}[5m])
```

### 4. Gauge Values

Для gauge метрик (текущие значения):

```promql
metric_name{filters}
```

**Примеры:**

```promql
# Process memory in MB (только ваш процесс Node.js)
restate_process_memory_usage{service="restate-workflow"} / 1024 / 1024

# System memory used in MB (вся используемая память хоста)
restate_system_memory_usage{service="restate-workflow",system_memory_state="used"} / 1024 / 1024

# System memory free in MB (свободная память хоста)
restate_system_memory_usage{service="restate-workflow",system_memory_state="free"} / 1024 / 1024

# Total rounds
restate_rounds_total{service="restate-workflow"}
```

**Разница между Process и System Memory:**

- **Process Memory**: Память только вашего приложения (~119 MB для Node.js процесса)
  - Используется для мониторинга утечек памяти в коде
  - Растет при увеличении нагрузки на приложение
- **System Memory Used**: Память всей системы/хоста (~1.7 GB для всех процессов)
  - Включает: Docker, все контейнеры, ОС, кеши, буферы
  - Используется для контроля общих ресурсов сервера
  - Важно чтобы не достигла лимита (Out of Memory)

**Label для System Memory:**

- `system_memory_state="used"` - используемая память
- `system_memory_state="free"` - свободная память

### 5. CPU Usage Metrics

**Метрика:** `restate_process_cpu_time_seconds_total`

Это **counter** (счетчик), который показывает **кумулятивное** время CPU в секундах с момента старта процесса.

**Labels:**

- `process_cpu_state`: "user" или "system"

  **User CPU Time** (`process_cpu_state="user"`):

  - Время выполнения **кода вашего приложения** в user space
  - Примеры: бизнес-логика, вычисления, обработка данных, парсинг JSON
  - Для Restate workflow: выполнение workflow логики, генерация случайных чисел, расчет выигрышей

  **System CPU Time** (`process_cpu_state="system"`):

  - Время выполнения **системных вызовов** от имени приложения в kernel space
  - Примеры: чтение/запись файлов, сетевые операции, работа с памятью
  - Для Restate workflow: gRPC вызовы, HTTP запросы, запись логов, работа с Restate storage

  **Типичное соотношение:**

  - Здоровое приложение: User 70-90%, System 10-30%
  - Если System > User: слишком много I/O операций (логи, сеть, диск)
  - Если User очень высокий: CPU-bound приложение (вычислительная нагрузка)

**Как вычисляется:**

1. **Сырое значение** (например, 24.308244 секунд):

   - Это общее CPU время с момента старта процесса
   - Накопительный счетчик (monotonic counter)

2. **Для получения % CPU используем rate():**

```promql
# CPU usage в процентах (0-100)
rate(restate_process_cpu_time_seconds_total{process_cpu_state="user"}[5m]) * 100
```

**Как работает rate():**

- Берет разницу между последним и первым значением в окне `[5m]`
- Делит на количество секунд в окне
- Результат: секунд CPU / секунду времени = доля CPU core

**Пример:**

- Значение в 12:00:00 = 20.0 секунд
- Значение в 12:01:00 = 20.7 секунд
- `rate()[1m]` = (20.7 - 20.0) / 60 = 0.0117 (1.17% одного CPU core)

**Значение 0.686604 означает:**

- Процесс использует ~68.7% одного CPU core
- Или ~0.69 CPU cores из доступных
- Это нормально для Node.js приложения под нагрузкой

**Примеры в дашборде:**

```promql
# Process CPU (User) в процентах
rate(restate_process_cpu_time_seconds_total{service="restate-workflow",process_cpu_state="user"}[5m]) * 100

# Process CPU (System) в процентах
rate(restate_process_cpu_time_seconds_total{service="restate-workflow",process_cpu_state="system"}[5m]) * 100

# Total CPU usage (User + System)
sum(rate(restate_process_cpu_time_seconds_total{service="restate-workflow"}[5m])) * 100
```

### 6. System CPU Metrics

**Метрика:** `restate_system_cpu_time_seconds_total`

Системное CPU время для всего хоста (не только процесса).

**Проблема:** Эта метрика имеет множество labels:

- `system_cpu_logical_number`: "0", "1", "2", ... (по каждому CPU core)
- `system_cpu_state`: "idle", "user", "system", "nice", "interrupt", "iowait", "steal"

На 8-ядерной системе это создаст ~40-60 time series!

**Правильные запросы:**

```promql
# Total CPU usage (все cores, все состояния кроме idle)
sum(rate(restate_system_cpu_time_seconds_total{system_cpu_state!="idle"}[5m])) * 100

# Average CPU usage per core (%)
avg(rate(restate_system_cpu_time_seconds_total{system_cpu_state!="idle"}[5m])) by (system_cpu_logical_number) * 100

# User CPU только
sum(rate(restate_system_cpu_time_seconds_total{system_cpu_state="user"}[5m])) * 100

# System CPU только
sum(rate(restate_system_cpu_time_seconds_total{system_cpu_state="system"}[5m])) * 100
```

**Рекомендация для dashboard:**
Используйте **process CPU** метрики вместо system CPU, так как они показывают только ваше приложение:

```promql
# Рекомендуется: Process CPU вместо System CPU
sum(rate(restate_process_cpu_time_seconds_total{service="restate-workflow"}[5m])) * 100
```

### 7. Success Rate Calculation

Для расчета процента успешных операций:

```promql
(rate(success_metric[5m]) / rate(total_metric[5m])) * 100
```

**Пример:**

```promql
# Workflow success rate percentage
rate(restate_bet_workflow_success_total{service="restate-workflow"}[5m]) /
rate(restate_bet_workflow_total{service="restate-workflow"}[5m]) * 100
```

## Troubleshooting: Почему NaN?

### Причина 1: Нет данных

- **Проверка:** `metric_bucket` возвращает пустой результат
- **Решение:** Убедитесь, что метрики поступают в Prometheus
- **Команда:** `curl 'http://localhost:9090/api/v1/query?query=metric_bucket'`

### Причина 2: rate() = 0

- **Проверка:** Счетчики не растут (старые данные)
- **Решение:** Запустите новые workflows для генерации метрик
- **Команда:** Откройте https://localhost:3333 и сделайте несколько ставок

### Причина 3: Неправильный синтаксис

- **Проверка:** `by (le)` находится в неправильном месте
- **Решение:** Используйте `sum by (le) (rate(...))`, НЕ `sum(rate(...)) by (le)`

### Причина 4: Отсутствует +Inf bucket

- **Проверка:** Histogram должен иметь bucket с `le="+Inf"`
- **Решение:** OpenTelemetry автоматически добавляет +Inf bucket

### Причина 5: Высокая кардинальность

- **Проверка:** Слишком много уникальных labels (sessionId, playerId)
- **Решение:** Удалите high-cardinality labels из histogram атрибутов
- **Статус:** ✅ Исправлено - используем только {status: "success/failed"}

## Best Practices

1. **Временные окна:**

   - Для rate: минимум `[1m]`, рекомендуется `[5m]`
   - Для increase: используйте то же окно, что и scrape interval

2. **Aggregation:**

   - Всегда используйте `sum by (le)` для histograms
   - Используйте `sum()` перед делением для средних значений

3. **Labels:**

   - Не добавляйте high-cardinality labels в histograms
   - Используйте service, status, но не sessionId, userId

4. **Bucket boundaries:**

   - Определяйте явно через `explicitBucketBoundaries`
   - Покрывайте ожидаемый диапазон значений

5. **Testing:**
   - Тестируйте запросы в Prometheus UI сначала
   - Проверяйте наличие данных через `/api/v1/query`

## Полезные команды

```bash
# Проверить метрики в Prometheus
curl 'http://localhost:9090/api/v1/query?query=restate_workflow_duration_milliseconds_bucket'

# Проверить histogram_quantile
curl 'http://localhost:9090/api/v1/query?query=histogram_quantile(0.5,sum(rate(restate_workflow_duration_milliseconds_bucket[5m]))by(le))'

# Проверить targets
curl 'http://localhost:9090/api/v1/targets'

# Открыть Grafana
open http://localhost:3000
```

## Ссылки на документацию

- [Prometheus Histogram](https://prometheus.io/docs/practices/histograms/)
- [histogram_quantile function](https://prometheus.io/docs/prometheus/latest/querying/functions/#histogram_quantile)
- [Grafana Prometheus data source](https://grafana.com/docs/grafana/latest/datasources/prometheus/)
- [OpenTelemetry Histograms](https://opentelemetry.io/docs/specs/otel/metrics/data-model/#histogram)
