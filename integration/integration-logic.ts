interface Round {
  roundId: string;
  sessionId: string;
  playerId: string;
  betAmount: number;
  status: 'open' | 'closed' | 'refunded';
  openedAt: number;
  winAmount?: number;
  closedAt?: number;
  refundedAt?: number;
}

interface Refund {
  roundId: string;
  sessionId: string;
  amount: number;
  timestamp: number;
}

interface Stats {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  refundRequests: number;
}

// In-memory storage
const rounds = new Map<string, Round>();
const refunds: Refund[] = [];
const stats: Stats = {
  totalRequests: 0,
  successfulRequests: 0,
  failedRequests: 0,
  refundRequests: 0,
};

const FAILURE_RATE = 0.1;

function isSuccessful(): boolean {
  return Math.random() > FAILURE_RATE;
}

// Бизнес-логика интеграции
export function openRound(
  roundId: string,
  sessionId: string,
  playerId: string,
  betAmount: number
) {
  stats.totalRequests++;

  if (!isSuccessful()) {
    stats.failedRequests++;
    throw new Error('Service temporarily unavailable');
  }

  stats.successfulRequests++;
  const round: Round = {
    roundId,
    sessionId,
    playerId,
    betAmount,
    status: 'open',
    openedAt: Date.now(),
  };
  rounds.set(roundId, round);

  return {
    success: true,
    roundId,
    message: 'Round opened',
  };
}

export function closeRound(
  roundId: string,
  sessionId: string,
  playerId: string,
  betAmount: number,
  winAmount: number
) {
  stats.totalRequests++;

  const round = rounds.get(roundId);

  if (!round) {
    stats.failedRequests++;
    const error = new Error('Round not found');
    (error as any).isNotFound = true;
    throw error;
  }

  if (round.status === 'closed') {
    stats.failedRequests++;
    const error = new Error('Round already closed');
    (error as any).isAlreadyExists = true;
    throw error;
  }

  if (!isSuccessful()) {
    stats.failedRequests++;
    throw new Error('Service temporarily unavailable');
  }

  stats.successfulRequests++;
  round.status = 'closed';
  round.winAmount = winAmount;
  round.closedAt = Date.now();

  return {
    success: true,
    roundId,
    message: 'Round closed',
  };
}

export function refundRound(
  roundId: string,
  sessionId: string,
  playerId: string,
  amount: number
) {
  stats.totalRequests++;
  stats.refundRequests++;

  const round = rounds.get(roundId);

  if (!round) {
    stats.failedRequests++;
    const error = new Error('Round not found');
    (error as any).isNotFound = true;
    throw error;
  }

  if (round.status === 'refunded') {
    stats.failedRequests++;
    const error = new Error('Round already refunded');
    (error as any).isAlreadyExists = true;
    throw error;
  }

  stats.successfulRequests++;
  round.status = 'refunded';
  round.refundedAt = Date.now();

  const refund: Refund = {
    roundId,
    sessionId,
    amount,
    timestamp: Date.now(),
  };
  refunds.push(refund);

  return {
    success: true,
    roundId,
    message: 'Refund processed',
  };
}

export function getIntegrationStats() {
  const totalRounds = rounds.size;
  const openRounds = Array.from(rounds.values()).filter(
    (r) => r.status === 'open'
  ).length;
  const closedRounds = Array.from(rounds.values()).filter(
    (r) => r.status === 'closed'
  ).length;
  const refundedRounds = Array.from(rounds.values()).filter(
    (r) => r.status === 'refunded'
  ).length;

  return {
    totalRequests: stats.totalRequests,
    successfulRequests: stats.successfulRequests,
    failedRequests: stats.failedRequests,
    refundRequests: stats.refundRequests,
    totalRounds,
    openRounds,
    closedRounds,
    refundedRounds,
  };
}

export { FAILURE_RATE };
