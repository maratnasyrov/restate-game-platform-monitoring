import winston from 'winston';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Создаем директорию для логов
const logsDir = path.join(__dirname, 'logs');

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.json()
  ),
  defaultMeta: {
    service: 'restate-workflow',
    environment: process.env.NODE_ENV || 'development',
  },
  transports: [
    // Записываем все логи в combined.log
    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 5,
    }),
    // Записываем только ошибки в error.log
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      maxsize: 10485760, // 10MB
      maxFiles: 5,
    }),
  ],
});

// Если не в production, также выводим в консоль
if (process.env.NODE_ENV !== 'production') {
  logger.add(
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(
          ({ level, message, timestamp, service, ...metadata }) => {
            let msg = `${timestamp} [${service}] ${level}: ${message}`;
            if (Object.keys(metadata).length > 0) {
              const filteredMetadata = { ...metadata };
              delete filteredMetadata.environment;
              if (Object.keys(filteredMetadata).length > 0) {
                msg += ` ${JSON.stringify(filteredMetadata)}`;
              }
            }
            return msg;
          }
        )
      ),
    })
  );
}

export default logger;
