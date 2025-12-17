# ============================================
# Stage 1: Builder - Сборка приложения
# ============================================
FROM node:22.13.1-bullseye AS builder

WORKDIR /app

# Устанавливаем pnpm с правильной версией
RUN npm install -g pnpm@8.10.2

# Копируем package.json и pnpm-lock.yaml для установки зависимостей
COPY package.json pnpm-lock.yaml ./

# Устанавливаем зависимости
RUN pnpm install --frozen-lockfile

# Копируем proto файлы
COPY proto ./proto

# Копируем остальной исходный код
COPY . .

# Собираем приложение
RUN pnpm build

# ============================================
# Stage 2: Production - Минимальный образ
# ============================================
FROM gcr.io/distroless/nodejs22-debian12

WORKDIR /app

# Копируем только необходимое из builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

# Указываем что запущено в Docker
ENV DOCKER_CONTAINER=true

# Distroless использует non-root пользователя по умолчанию
# Порт для Restate endpoint
EXPOSE 9080

# Запускаем скомпилированное приложение
CMD ["dist/index.js"]
