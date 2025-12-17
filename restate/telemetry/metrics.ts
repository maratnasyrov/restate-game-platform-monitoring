import { metrics } from '@opentelemetry/api';

const meter = metrics.getMeter('restate-workflow', '1.0.0');

// Счетчики
export const betWorkflowCounter = meter.createCounter('bet_workflow_total', {
  description: 'Total number of bet workflows executed',
});

export const betWorkflowSuccessCounter = meter.createCounter(
  'bet_workflow_success_total',
  {
    description: 'Total number of successful bet workflows',
  }
);

export const betWorkflowFailureCounter = meter.createCounter(
  'bet_workflow_failure_total',
  {
    description: 'Total number of failed bet workflows',
  }
);

export const compensationCounter = meter.createCounter(
  'compensation_executed_total',
  {
    description: 'Total number of compensations executed',
  }
);

export const roundCounter = meter.createCounter('rounds_total', {
  description: 'Total number of game rounds',
});

// Гистограммы
export const betAmountHistogram = meter.createHistogram('bet_amount', {
  description: 'Distribution of bet amounts',
  unit: 'currency',
  advice: {
    explicitBucketBoundaries: [1, 5, 10, 25, 50, 100, 250, 500, 1000, 5000],
  },
});

export const winAmountHistogram = meter.createHistogram('win_amount', {
  description: 'Distribution of win amounts',
  unit: 'currency',
  advice: {
    explicitBucketBoundaries: [
      0, 10, 50, 100, 250, 500, 1000, 2500, 5000, 10000,
    ],
  },
});

export const workflowDurationHistogram = meter.createHistogram(
  'workflow_duration',
  {
    description: 'Duration of bet workflows',
    unit: 'ms',
    advice: {
      explicitBucketBoundaries: [
        10, 25, 50, 75, 100, 150, 200, 300, 500, 750, 1000, 2000, 5000,
      ],
    },
  }
);

export const balanceHistogram = meter.createHistogram('session_balance', {
  description: 'Distribution of session balances',
  unit: 'currency',
  advice: {
    explicitBucketBoundaries: [
      0, 100, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000,
    ],
  },
});

// Observable Gauges (асинхронные метрики)
export const activeSessionsGauge = meter.createObservableGauge(
  'active_sessions',
  {
    description: 'Number of active sessions',
  }
);

// Вспомогательные функции для записи метрик
export function recordBetWorkflow(
  success: boolean,
  duration: number,
  attributes: Record<string, string | number> = {}
) {
  betWorkflowCounter.add(1, attributes);
  workflowDurationHistogram.record(duration, attributes);

  if (success) {
    betWorkflowSuccessCounter.add(1, attributes);
  } else {
    betWorkflowFailureCounter.add(1, attributes);
  }
}

export function recordBet(
  betAmount: number,
  attributes: Record<string, string | number> = {}
) {
  betAmountHistogram.record(betAmount, attributes);
  roundCounter.add(1, attributes);
}

export function recordWin(
  winAmount: number,
  attributes: Record<string, string | number> = {}
) {
  winAmountHistogram.record(winAmount, attributes);
}

export function recordBalance(
  balance: number,
  attributes: Record<string, string | number> = {}
) {
  balanceHistogram.record(balance, attributes);
}

export function recordCompensation(
  attributes: Record<string, string | number> = {}
) {
  compensationCounter.add(1, attributes);
}
