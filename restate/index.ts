import './telemetry/telemetry.js'; // Инициализация OpenTelemetry должна быть первой
import { startTelemetry } from './telemetry/telemetry.js';
import * as restate from '@restatedev/restate-sdk';
import http2 from 'http2';
import { gameClient, integrationClient } from './grpc-clients.js';
import { RpcError } from '@protobuf-ts/runtime-rpc';
import logger from './logger.js';
import {
  recordBetWorkflow,
  recordBet,
  recordWin,
  recordBalance,
  recordCompensation,
} from './telemetry/metrics.js';

interface CreateSessionParams {
  playerId: string;
  initialBalance?: number;
}

interface RoundData {
  roundId: string;
  betAmount: number;
  winAmount: number;
  multiplier: number;
  timestamp: number;
}

interface BetWorkflowParams {
  sessionId: string;
  playerId: string;
  betAmount: number;
}

interface OpenRoundResponse {
  success: boolean;
  roundId?: string;
  message?: string;
}

interface GameResponse {
  success: boolean;
  roundId: string;
  winAmount: number;
  multiplier: number;
  sessionStats?: {
    totalRounds: number;
    totalBet: number;
    totalWin: number;
  };
}

interface CloseRoundResponse {
  success: boolean;
  roundId?: string;
  message?: string;
  winAmount?: number;
}

interface BetWorkflowResult {
  success: boolean;
  error?: string;
  roundId?: string;
  betAmount?: number;
  winAmount?: number;
  multiplier?: number;
  balance?: number;
  refunded?: boolean;
  compensated?: boolean;
}

const sessionObject = restate.object({
  name: 'sessionObject',
  handlers: {
    create: async (ctx: restate.ObjectContext, params: CreateSessionParams) => {
      ctx.console.info(
        `[Restate Object] 🆕 Creating session for player ${params.playerId}`,
        params
      );
      const balance = params.initialBalance || 1000;
      ctx.set('balance', balance);
      ctx.set('playerId', params.playerId);
      ctx.set('rounds', []);
      return { balance };
    },

    getBalance: async (ctx: restate.ObjectContext) => {
      return (await ctx.get<number>('balance')) || 0;
    },

    debit: async (ctx: restate.ObjectContext, amount: number) => {
      const balance = (await ctx.get<number>('balance')) || 0;
      const newBalance = balance - amount;
      ctx.set('balance', newBalance);
      return newBalance;
    },

    credit: async (ctx: restate.ObjectContext, amount: number) => {
      const balance = (await ctx.get<number>('balance')) || 0;
      const newBalance = balance + amount;
      ctx.set('balance', newBalance);
      return newBalance;
    },

    addRound: async (ctx: restate.ObjectContext, roundData: RoundData) => {
      const rounds = (await ctx.get<RoundData[]>('rounds')) || [];
      rounds.push(roundData);
      ctx.set('rounds', rounds);
    },
  },
});

const RETRY_POLICY = {
  initialRetryInterval: 1000, // 1 секунда
  retryIntervalFactor: 2.0, // экспоненциальный рост: 1s, 2s, 4s, 8s...
  maxRetryInterval: 10000, // максимум 10 секунд между попытками
  maxRetryAttempts: 10, // максимум 5 попыток
};

const betWorkflow = restate.workflow({
  name: 'betWorkflow',
  handlers: {
    run: async (
      ctx: restate.WorkflowContext,
      params: BetWorkflowParams
    ): Promise<BetWorkflowResult> => {
      const { sessionId, playerId, betAmount } = params;
      const roundId = `round_${sessionId}_${ctx.rand.uuidv4()}`;
      const compensations: Array<() => Promise<void>> = [];
      const startTime = Date.now();

      ctx.console.info('[Restate Workflow] 🎯 Starting bet workflow', {
        sessionId,
        playerId,
        betAmount,
        roundId,
      });

      // Записываем метрику ставки (без sessionId/playerId для гистограммы)
      recordBet(betAmount);

      try {
        // Валидация входных данных (бизнес-логика)
        if (betAmount <= 0) {
          throw new restate.TerminalError('Bet amount must be positive', {
            errorCode: 400,
          });
        }

        // Проверяем баланс (бизнес-логика - не ретраим)
        const balance = await ctx
          .objectClient(sessionObject, sessionId)
          .getBalance();
        ctx.console.info('[Restate Workflow] 💰 Current balance', { balance });

        if (balance < betAmount) {
          ctx.console.warn('[Restate Workflow] ❌ Insufficient balance', {
            balance,
            betAmount,
          });
          throw new restate.TerminalError(
            `Insufficient balance: ${balance} < ${betAmount}`,
            { errorCode: 400 }
          );
        }

        // Шаг 1: Открываем раунд в интеграции (временные сбои ретраятся)
        ctx.console.info(
          '[Restate Workflow] 📤 Step 1: Opening round in Integration'
        );
        const openResult = await ctx.run(
          'openRound',
          async (): Promise<OpenRoundResponse> => {
            try {
              console.log({
                roundId: roundId,
                sessionId: sessionId,
                playerId: String(playerId),
                betAmount: betAmount,
              });
              const { response } = await integrationClient.openRound({
                roundId: roundId,
                sessionId: sessionId,
                playerId: String(playerId),
                betAmount: betAmount,
              });

              if (!response.success) {
                throw new restate.TerminalError(
                  response.message || 'Failed to open round',
                  { errorCode: 400 }
                );
              }

              return {
                success: true,
                roundId: response.roundId,
                message: response.message,
              };
            } catch (error: any) {
              // gRPC ошибки
              if (error instanceof RpcError) {
                // UNAVAILABLE, DEADLINE_EXCEEDED и т.д. - временные ошибки
                if (
                  error.code === 'UNAVAILABLE' ||
                  error.code === 'DEADLINE_EXCEEDED' ||
                  error.code === 'RESOURCE_EXHAUSTED'
                ) {
                  throw new Error(`gRPC temporary error: ${error.message}`);
                }
                // Другие gRPC ошибки - постоянные
                throw new restate.TerminalError(
                  `gRPC error: ${error.message}`,
                  {
                    errorCode: 500,
                  }
                );
              }
              throw error;
            }
          },
          RETRY_POLICY
        );
        ctx.console.info('[Restate Workflow] ✅ Round opened successfully');

        // Добавляем компенсацию для отмены раунда (с retry)
        compensations.push(() =>
          ctx.run(
            'refund',
            async () => {
              ctx.console.info(
                '[Restate Workflow] 💸 Compensating: refunding round',
                { roundId }
              );
              try {
                const { response } = await integrationClient.refund({
                  roundId: roundId,
                  sessionId: sessionId,
                  amount: betAmount,
                });

                if (!response.success) {
                  throw new restate.TerminalError(
                    `Refund failed: ${response.message}`,
                    { errorCode: 400 }
                  );
                }
              } catch (error: any) {
                if (error instanceof RpcError) {
                  if (
                    error.code === 'UNAVAILABLE' ||
                    error.code === 'DEADLINE_EXCEEDED'
                  ) {
                    throw new Error('Refund temporary failure');
                  }
                  throw new restate.TerminalError(
                    `Refund failed: ${error.message}`,
                    {
                      errorCode: 500,
                    }
                  );
                }
                throw error;
              }
            },
            RETRY_POLICY
          )
        );

        // Шаг 2: Списываем ставку
        ctx.console.info(
          '[Restate Workflow] 💸 Step 2: Debiting from balance',
          {
            betAmount,
          }
        );
        await ctx.objectClient(sessionObject, sessionId).debit(betAmount);

        // Добавляем компенсацию для возврата баланса (без retry - это объект)
        compensations.push(async () => {
          ctx.console.info(
            '[Restate Workflow] 💰 Compensating: crediting back',
            { betAmount }
          );
          await ctx.objectClient(sessionObject, sessionId).credit(betAmount);
        });

        // Шаг 3: Получаем результат игры (временные сбои ретраятся)
        ctx.console.info('[Restate Workflow] 🎮 Step 3: Playing game');
        const gameResult = await ctx.run(
          'playGame',
          async (): Promise<GameResponse> => {
            try {
              const { response } = await gameClient.play({
                sessionId: sessionId,
                roundId: roundId,
                betAmount: betAmount,
              });

              if (!response.success) {
                throw new Error('Game server returned failure');
              }

              return {
                success: true,
                roundId: response.roundId,
                winAmount: response.winAmount,
                multiplier: response.multiplier,
                sessionStats: response.sessionStats
                  ? {
                      totalRounds: response.sessionStats.totalRounds,
                      totalBet: response.sessionStats.totalBet,
                      totalWin: response.sessionStats.totalWin,
                    }
                  : undefined,
              };
            } catch (error: any) {
              if (error instanceof RpcError) {
                if (
                  error.code === 'UNAVAILABLE' ||
                  error.code === 'DEADLINE_EXCEEDED'
                ) {
                  throw new Error(`Game server error: ${error.message}`);
                }
                throw new restate.TerminalError(
                  `Game request error: ${error.message}`,
                  {
                    errorCode: 500,
                  }
                );
              }
              throw error;
            }
          },
          RETRY_POLICY
        );

        const { winAmount, multiplier } = gameResult;
        ctx.console.info('[Restate Workflow] 🎲 Game result', {
          multiplier,
          winAmount,
        });

        // Шаг 4: Закрываем раунд (временные сбои ретраятся)
        ctx.console.info('[Restate Workflow] 🔒 Step 4: Closing round');
        const closeResult = await ctx.run(
          'closeRound',
          async (): Promise<CloseRoundResponse> => {
            try {
              const { response } = await integrationClient.closeRound({
                roundId: roundId,
                sessionId: sessionId,
                playerId: String(playerId),
                betAmount: betAmount,
                winAmount: winAmount,
              });

              if (!response.success) {
                throw new restate.TerminalError(
                  response.message || 'Failed to close round',
                  { errorCode: 400 }
                );
              }

              return {
                success: true,
                roundId: response.roundId,
                message: response.message,
                winAmount: response.winAmount,
              };
            } catch (error: any) {
              if (error instanceof RpcError) {
                if (
                  error.code === 'UNAVAILABLE' ||
                  error.code === 'DEADLINE_EXCEEDED'
                ) {
                  throw new Error(error.message || 'Server error');
                }
                throw new restate.TerminalError(
                  error.message || 'Client error',
                  {
                    errorCode: 500,
                  }
                );
              }
              throw error;
            }
          },
          RETRY_POLICY
        );
        ctx.console.info('[Restate Workflow] ✅ Round closed successfully');

        // Шаг 5: Начисляем выигрыш
        ctx.console.info('[Restate Workflow] 💰 Step 5: Crediting win amount', {
          winAmount,
        });
        const newBalance = await ctx
          .objectClient(sessionObject, sessionId)
          .credit(winAmount);

        // Записываем метрики выигрыша и баланса (без sessionId/playerId для гистограмм)
        recordWin(winAmount);
        recordBalance(newBalance);

        // Сохраняем раунд
        // await ctx.objectClient(sessionObject, sessionId).addRound({
        //   roundId,
        //   betAmount,
        //   winAmount,
        //   multiplier,
        //   timestamp: Date.now(),
        // });

        // Записываем успешное завершение workflow
        const duration = Date.now() - startTime;
        // Для гистограммы duration не передаем sessionId/playerId - они создают слишком много серий
        recordBetWorkflow(true, duration, { status: 'success' });

        ctx.console.info(
          '[Restate Workflow] ✅ Workflow completed successfully',
          {
            newBalance,
            duration,
          }
        );

        return {
          success: true,
          roundId,
          betAmount,
          winAmount,
          multiplier,
          balance: newBalance,
        };
      } catch (error) {
        // Логируем тип ошибки
        const isTerminal = error instanceof restate.TerminalError;
        ctx.console.warn('[Restate Workflow] ⚠️  Error caught', {
          errorType: isTerminal ? 'Terminal' : 'Transient',
          error: error instanceof Error ? error.message : String(error),
        });

        // Выполняем компенсации только для Terminal ошибок
        // (для transient ошибок Restate сам сделает retry)
        if (isTerminal && compensations.length > 0) {
          ctx.console.info(
            '[Restate Workflow] 🔄 Running compensations in reverse order',
            { count: compensations.length }
          );

          for (const compensation of compensations.reverse()) {
            try {
              await compensation();
              // Записываем метрику компенсации (счетчик, можно с labels)
              recordCompensation({ success: 'true' });
            } catch (compError) {
              ctx.console.error('[Restate Workflow] ❌ Compensation failed', {
                error:
                  compError instanceof Error
                    ? compError.message
                    : String(compError),
              });
              // Записываем неудачную компенсацию
              recordCompensation({ success: 'false' });
              // Продолжаем выполнять остальные компенсации
            }
          }
        }

        const errorMessage =
          error instanceof Error ? error.message : 'Unknown error';

        // Записываем неудачное завершение workflow
        const duration = Date.now() - startTime;
        // Для гистограммы duration не передаем sessionId/playerId
        recordBetWorkflow(false, duration, {
          status: 'failed',
          errorType: isTerminal ? 'terminal' : 'transient',
        });

        ctx.console.error('[Restate Workflow] ❌ Workflow failed', {
          errorMessage,
          duration,
        });

        // Пробрасываем Terminal ошибки дальше
        if (isTerminal) {
          throw error;
        }

        // Для transient ошибок возвращаем результат с ошибкой
        // (но это не должно происходить, т.к. Restate будет ретраить)
        return {
          success: false,
          error: errorMessage,
          compensated: isTerminal && compensations.length > 0,
        };
      }
    },
  },
});

const handler = restate.createEndpointHandler({
  services: [sessionObject, betWorkflow],
});

const PORT = process.env.PORT || 9080;

// Инициализируем OpenTelemetry
startTelemetry();

http2
  .createServer(handler)
  .listen(PORT, () => {
    logger.info('Restate workflow service started', {
      port: PORT,
      protocol: 'HTTP/2',
      services: ['sessionObject', 'betWorkflow'],
      environment: process.env.NODE_ENV || 'development',
      telemetry: 'enabled',
    });
  })
  .on('error', (error) => {
    logger.error('Failed to start server', { error: error.message });
    process.exit(1);
  });

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  process.exit(0);
});
