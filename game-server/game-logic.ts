interface Session {
  sessionId: string;
  totalRounds: number;
  totalBet: number;
  totalWin: number;
  transactions: Array<{
    roundId: string;
    betAmount: number;
    winAmount: number;
    multiplier: number;
    timestamp: number;
  }>;
}

// In-memory storage
const sessions = new Map<string, Session>();

// Функция расчета выигрыша
function calculateWin(betAmount: number): {
  winAmount: number;
  multiplier: number;
} {
  const random = Math.random();

  if (random < 0.4) {
    return { winAmount: 0, multiplier: 0 };
  } else if (random < 0.7) {
    const multiplier = Math.random() * 2;
    return { winAmount: betAmount * multiplier, multiplier };
  } else if (random < 0.9) {
    const multiplier = 2 + Math.random() * 8;
    return { winAmount: betAmount * multiplier, multiplier };
  } else if (random < 0.98) {
    const multiplier = 10 + Math.random() * 40;
    return { winAmount: betAmount * multiplier, multiplier };
  } else if (random < 0.995) {
    const multiplier = 50 + Math.random() * 150;
    return { winAmount: betAmount * multiplier, multiplier };
  } else {
    const multiplier = 200 + Math.random() * 800;
    return { winAmount: betAmount * multiplier, multiplier };
  }
}

// Бизнес-логика игры
export function playGame(
  sessionId: string,
  roundId: string,
  betAmount: number
) {
  // Создаем или получаем сессию
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, {
      sessionId,
      totalRounds: 0,
      totalBet: 0,
      totalWin: 0,
      transactions: [],
    });
  }

  const session = sessions.get(sessionId)!;
  const { winAmount, multiplier } = calculateWin(betAmount);

  // Обновляем сессию
  session.totalRounds++;
  session.totalBet += betAmount;
  session.totalWin += winAmount;
  session.transactions.push({
    roundId,
    betAmount,
    winAmount,
    multiplier,
    timestamp: Date.now(),
  });

  return {
    success: true,
    roundId,
    winAmount,
    multiplier,
    sessionStats: {
      totalRounds: session.totalRounds,
      totalBet: session.totalBet,
      totalWin: session.totalWin,
    },
  };
}

export function getGameStats() {
  const totalSessions = sessions.size;
  let totalRounds = 0;
  let totalBets = 0;
  let totalWins = 0;

  sessions.forEach((session) => {
    totalRounds += session.totalRounds;
    totalBets += session.totalBet;
    totalWins += session.totalWin;
  });

  return {
    totalSessions,
    totalRounds,
    totalBets,
    totalWins,
    activeSessions: totalSessions,
  };
}
