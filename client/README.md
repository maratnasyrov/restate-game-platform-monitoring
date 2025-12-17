# Web Client - Restate Workflow UI

Веб-интерфейс для тестирования Restate Workflow с управлением сессиями и ставками.
Express сервер работает как Gateway, проксируя запросы к Restate и раздавая статические файлы.

## Особенности

- ✅ HTTPS с самоподписанным сертификатом (порт 3333)
- ✅ Express Gateway с API эндпоинтами
- ✅ Раздача статики из `public/`
- ✅ Hot reload через `tsx watch` (автоматический перезапуск)
- ✅ Подключение к Docker Restate через localhost:8080
- ✅ Управление сессиями игроков
- ✅ Запуск bet workflow
- ✅ Мониторинг баланса и истории раундов

## Требования

- Node.js 22+
- pnpm
- **Docker Compose должен быть запущен** (для подключения к Restate)

## Быстрый старт

```bash
# Установка зависимостей (только первый раз)
pnpm install

# Запуск HTTPS сервера с hot-reload
npx tsx watch server.ts
```

Откройте https://localhost:3333 в браузере.

## Доступные команды

```bash
# Разработка с hot reload (tsx автоматически перезапускает при изменениях)
npx tsx watch server.ts

# Через npm script
pnpm run server

# Просто запуск без watch
npx tsx server.ts
```

## Структура

```
client/
├── public/
│   ├── index.html       # UI клиента
│   ├── app.js          # Логика взаимодействия с Restate
│   └── styles.css      # Стили интерфейса
├── server.ts           # Express HTTPS сервер (Gateway + статика)
├── localhost-cert.pem  # SSL сертификат (self-signed)
├── localhost-key.pem   # SSL приватный ключ
├── tsconfig.json       # TypeScript конфигурация
└── package.json
```

## Gateway функции

Server.ts работает как Gateway между клиентом и Restate:

- **Раздача статики**: `GET /` → `public/index.html`
- **Proxy к Restate**: API эндпоинты проксируют запросы к `http://localhost:8080`
- **Middleware**: Логирование, обработка ошибок, CORS
- **HTTPS**: Безопасное соединение с браузером

Это позволяет:

- Добавлять аутентификацию перед Restate
- Логировать все запросы
- Трансформировать данные
- Кэшировать ответы

## Конфигурация

### Порт сервера

По умолчанию сервер запускается на порту 3333. Изменить можно в `server.ts`:

```typescript
const PORT = process.env.PORT || 3333;
```

### SSL Сертификаты

Проект использует самоподписанные сертификаты для локальной разработки:

- `localhost-cert.pem` - публичный сертификат
- `localhost-key.pem` - приватный ключ

При первом открытии браузер предупредит о небезопасном соединении - это нормально для self-signed сертификатов.

**Создание новых сертификатов (если нужно):**

```bash
openssl req -x509 -newkey rsa:4096 -keyout localhost-key.pem \
  -out localhost-cert.pem -days 365 -nodes \
  -subj "/CN=localhost"
```

## Использование

### 1. Создание сессии

1. Введите Player ID (например: `player-123`)
2. Введите начальный баланс (например: `10000`)
3. Нажмите "Create Session"

### 2. Запуск Bet Workflow

1. Введите сумму ставки (например: `100`)
2. Нажмите "Run Bet Workflow"
3. Наблюдайте за результатом в консоли

### 3. Проверка баланса

- Нажмите "Get Balance" для просмотра текущего баланса

## Взаимодействие с Restate

Клиент отправляет HTTP запросы к Restate Ingress:

```javascript
// Создание сессии
POST http://localhost:8080/sessionObject/{sessionId}/create
Content-Type: application/json
{
  "playerId": "player-123",
  "initialBalance": 10000
}

// Запуск bet workflow
POST http://localhost:8080/betWorkflow/{sessionId}/run/send
Content-Type: application/json
{
  "sessionId": "session-001",
  "playerId": "player-123",
  "betAmount": 100
}

// Получение баланса
POST http://localhost:8080/sessionObject/{sessionId}/getBalance
Content-Type: application/json
{}
```

## Troubleshooting

### Браузер показывает ошибку SSL

**Решение:** Примите самоподписанный сертификат:

- **Chrome/Edge:** Advanced → Proceed to localhost (unsafe)
- **Firefox:** Advanced → Accept the Risk and Continue
- **Safari:** Show Details → visit this website

### Ошибка "Failed to connect to Restate"

**Причины:**

1. Docker Compose не запущен
2. Restate не успел стартовать
3. Неправильный URL

**Решение:**

```bash
# Проверьте, что Docker запущен
docker-compose ps | grep restate-dev

# Проверьте доступность Restate
curl http://localhost:8080/restate/health

# Убедитесь что порт 8080 открыт
lsof -i :8080
```

### Порт 3333 уже занят

**Решение:** Измените порт в `server.ts` или через переменную окружения:

```bash
PORT=3334 npx tsx watch server.ts
```

### Hot reload не работает

**Решение:**

1. Убедитесь, что используете `tsx watch`, а не просто `tsx`:

   ```bash
   npx tsx watch server.ts  # ✅ Правильно
   npx tsx server.ts        # ❌ Без hot reload
   ```

2. При изменении файлов в `public/` обновите страницу в браузере (F5)

3. При изменении `server.ts` - tsx автоматически перезапустит сервер

## Разработка

### Редактирование UI

Файлы в `public/` обновляются при перезагрузке страницы:

```bash
# Запустите сервер с watch
npx tsx watch server.ts

# Редактируйте файлы
vim public/index.html   # HTML разметка
vim public/app.js       # JavaScript логика
vim public/styles.css   # CSS стили

# Обновите страницу в браузере (F5)
```

### Редактирование сервера

При изменении `server.ts` - tsx автоматически перезапустит сервер:

```bash
# Запустите сервер с watch
npx tsx watch server.ts

# Отредактируйте server.ts
vim server.ts

# tsx автоматически перезапустит сервер
# Страницу в браузере нужно обновить вручную
```

### Отладка

Откройте Chrome DevTools (F12):

- **Console** - логи JavaScript
- **Network** - HTTP запросы к Restate
- **Application** - localStorage, cookies

### Логирование в server.ts

Добавьте логи в Express middleware:

```typescript
app.use((req, res, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});
```

## Production Build

Проект не требует отдельной сборки - используется прямая раздача статики через Express:

```bash
# Запуск в production режиме
NODE_ENV=production npx tsx server.ts

# Или с установленным tsx глобально
tsx server.ts
```

Для деплоя скопируйте все файлы на сервер и запустите с PM2 или systemd:

```bash
# С PM2
pm2 start server.ts --name client-ui --interpreter tsx

# С systemd (создайте service file)
[Service]
ExecStart=/usr/bin/npx tsx /path/to/server.ts
WorkingDirectory=/path/to/client
```

## API Reference

### Session Object

```javascript
// Создать сессию
POST /sessionObject/{sessionId}/create
Body: { playerId: string, initialBalance: number }

// Получить баланс
POST /sessionObject/{sessionId}/getBalance
Body: {}

// Дебет (списание)
POST /sessionObject/{sessionId}/debit
Body: { amount: number }

// Кредит (пополнение)
POST /sessionObject/{sessionId}/credit
Body: { amount: number }

// Добавить раунд
POST /sessionObject/{sessionId}/addRound
Body: { roundId: string, betAmount: number, winAmount: number, ... }
```

### Bet Workflow

```javascript
// Запустить bet workflow
POST /betWorkflow/{sessionId}/run/send
Body: { sessionId: string, playerId: string, betAmount: number }
```

## Мониторинг

После выполнения workflow, метрики доступны в:

- **Grafana**: http://localhost:3000 (admin/admin)
  - Dashboard: "Restate Workflow Monitoring"
- **Prometheus**: http://localhost:9090
  - Query: `restate_bet_workflow_total`

## Дополнительная информация

- [Restate Documentation](https://docs.restate.dev)
- [Express Documentation](https://expressjs.com)
- [tsx - TypeScript Execute](https://github.com/privatenumber/tsx)
- [Main Project README](../README.md)
