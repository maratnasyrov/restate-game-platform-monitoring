# Restate Workflow Service

Сервис для управления ставками с поддержкой мониторинга и логирования.

## 🚀 Быстрый старт

### Запуск сервиса

```bash
cd services-grpc/restate
pnpm install
pnpm start:dev
```

### Запуск мониторинга (метрики + логи)

```bash
docker-compose -f docker-compose.monitoring.yml up -d
```

Откроется:

- **Grafana**: http://localhost:3000 (admin/admin) - дашборды, метрики, логи
- **Prometheus**: http://localhost:9090 - метрики
- **Loki**: http://localhost:3100 - логи

## 📊 Что внутри

- ✅ **gRPC** сервис на TypeScript
- ✅ **OpenTelemetry** - метрики и трейсы
- ✅ **Winston** - структурированные логи
- ✅ **Prometheus** - хранение метрик
- ✅ **Loki** - хранение логов
- ✅ **Grafana** - визуализация (10 панелей)

## 📚 Документация

**Полное руководство**: [README-MONITORING.md](./README-MONITORING.md)

- 📊 Просмотр метрик (бизнес + системные)
- 📝 Просмотр логов (фильтры, поиск)
- 🎛️ Список всех метрик
- 🔧 Конфигурация
- 🛠️ Troubleshooting

## Структура

```
services-grpc/restate/
├── index.ts                        # Основной код сервиса
├── telemetry.ts                    # Инициализация OpenTelemetry
├── metrics.ts                      # Определение метрик
├── logger.ts                       # Winston logger
├── docker-compose.monitoring.yml   # Стек мониторинга
├── otel-collector-config.yaml      # Конфиг OTel
├── prometheus.yml                  # Конфиг Prometheus
├── promtail-config.yaml           # Сбор логов
├── grafana-dashboard.json         # Готовый дашборд
└── README-MONITORING.md           # Полная документация
```

## Команды

```bash
# Разработка
pnpm dev              # Запуск с hot reload
pnpm build            # Сборка в dist/
pnpm start            # Запуск production build

# gRPC
pnpm generate         # Генерация TypeScript из proto файлов

# Мониторинг
docker-compose -f docker-compose.monitoring.yml up -d    # Запустить стек
docker-compose -f docker-compose.monitoring.yml down     # Остановить
docker-compose -f docker-compose.monitoring.yml logs -f  # Логи стека
```

## Метрики (краткий список)

- `bet_workflow_total` - всего workflow
- `bet_workflow_success_total` - успешных
- `workflow_duration` - длительность
- `bet_amount` / `win_amount` - суммы ставок/выигрышей
- `system.cpu.utilization` - CPU
- `system.memory.usage` - память

Полный список: [README-MONITORING.md](./README-MONITORING.md#-собираемые-метрики)

## Просмотр логов в Grafana

```logql
# Все логи
{service="restate-workflow"}

# Только ошибки
{service="restate-workflow", level="error"}

# Поиск
{service="restate-workflow"} |= "bet"
```

Подробнее: [README-MONITORING.md](./README-MONITORING.md#-просмотр-логов)
