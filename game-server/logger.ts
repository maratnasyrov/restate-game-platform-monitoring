import winston from 'winston';

const { combine, timestamp, printf, colorize, errors } = winston.format;

// Кастомный формат для красивого вывода
const customFormat = printf(
  ({ level, message, timestamp, service, ...metadata }) => {
    let msg = `${timestamp} [${service}] ${level}: ${message}`;

    // Добавляем metadata если есть
    if (Object.keys(metadata).length > 0) {
      msg += ` ${JSON.stringify(metadata)}`;
    }

    return msg;
  }
);

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  defaultMeta: { service: 'game-server-grpc' },
  format: combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    customFormat
  ),
  transports: [
    // Консоль с цветами для dev
    new winston.transports.Console({
      format: combine(
        colorize(),
        timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        customFormat
      ),
    }),
    // Файл для всех логов
    new winston.transports.File({
      filename: 'logs/game-server.log',
      format: combine(timestamp(), winston.format.json()),
    }),
    // Отдельный файл для ошибок
    new winston.transports.File({
      filename: 'logs/game-server-error.log',
      level: 'error',
      format: combine(timestamp(), winston.format.json()),
    }),
  ],
});
