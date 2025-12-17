import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { HostMetrics } from '@opentelemetry/host-metrics';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions';
import logger from '../logger.js';

// Определяем дефолтный endpoint в зависимости от окружения
const getDefaultOtelEndpoint = () => {
  // Если запущено в Docker, используем host.docker.internal для Mac/Windows
  // или сеть Docker Compose
  if (process.env.DOCKER_CONTAINER === 'true') {
    return 'http://host.docker.internal:4318';
  }
  return 'http://localhost:4318';
};

const OTEL_EXPORTER_OTLP_ENDPOINT =
  process.env.OTEL_EXPORTER_OTLP_ENDPOINT || getDefaultOtelEndpoint();

// Создаем ресурс с метаданными сервиса
const resource = resourceFromAttributes({
  [ATTR_SERVICE_NAME]: 'restate-workflow',
  [ATTR_SERVICE_VERSION]: '1.0.0',
  environment: process.env.NODE_ENV || 'development',
});

// Настраиваем экспортер трейсов
const traceExporter = new OTLPTraceExporter({
  url: `${OTEL_EXPORTER_OTLP_ENDPOINT}/v1/traces`,
  headers: {},
});

// Настраиваем экспортер метрик
const metricExporter = new OTLPMetricExporter({
  url: `${OTEL_EXPORTER_OTLP_ENDPOINT}/v1/metrics`,
  headers: {},
});

// Создаем reader для периодического экспорта метрик
const metricReader = new PeriodicExportingMetricReader({
  exporter: metricExporter,
  exportIntervalMillis: 500, // Экспортируем метрики каждые 500ms (ultra real-time)
});

// Инициализируем OpenTelemetry SDK
const sdk = new NodeSDK({
  resource,
  traceExporter,
  metricReader,
  instrumentations: [
    getNodeAutoInstrumentations({
      // Отключаем некоторые инструментации, которые могут быть избыточными
      '@opentelemetry/instrumentation-fs': {
        enabled: false,
      },
    }),
  ],
});

// Инициализация host метрик (CPU, память, и т.д.)
let hostMetrics: HostMetrics | null = null;

// Автоматически запускаем SDK при импорте модуля
try {
  sdk.start();
  logger.info('OpenTelemetry SDK started', {
    endpoint: OTEL_EXPORTER_OTLP_ENDPOINT,
    serviceName: 'restate-workflow',
  });
} catch (error) {
  logger.error('Failed to start OpenTelemetry SDK', {
    error: error instanceof Error ? error.message : String(error),
  });
}

// Запускаем host metrics
export function startTelemetry() {
  try {
    // SDK уже запущен, только инициализируем host metrics
    hostMetrics = new HostMetrics({
      meterProvider: sdk['_meterProvider'], // Используем MeterProvider из SDK
      name: 'restate-workflow-host-metrics',
    });
    hostMetrics.start();

    logger.info('OpenTelemetry host metrics initialized', {
      hostMetrics: 'enabled',
    });
  } catch (error) {
    logger.error('Failed to initialize host metrics', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

// Graceful shutdown
export async function stopTelemetry() {
  try {
    // Host metrics остановятся автоматически при shutdown SDK
    await sdk.shutdown();
    logger.info('OpenTelemetry shut down successfully');
  } catch (error) {
    logger.error('Error shutting down OpenTelemetry', {
      error: error instanceof Error ? error.message : String(error),
    });
  }
} // Обработка сигналов завершения
process.on('SIGTERM', async () => {
  await stopTelemetry();
  process.exit(0);
});

process.on('SIGINT', async () => {
  await stopTelemetry();
  process.exit(0);
});
