import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { playGame, getGameStats } from './game-logic.js';
import { logger } from './logger.js';
import type {
  PlayRequest,
  PlayResponse,
  StatsRequest,
  StatsResponse,
} from './generated/game.js';

// Типы для gRPC service definition
interface GameServiceDefinition {
  GameService: {
    service: grpc.ServiceDefinition;
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROTO_PATH = join(__dirname, './proto/game.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const gameProto = protoDescriptor.game as unknown as GameServiceDefinition;

// gRPC Service Implementation
const gameServiceImpl = {
  Play: (
    call: grpc.ServerUnaryCall<PlayRequest, PlayResponse>,
    callback: grpc.sendUnaryData<PlayResponse>
  ) => {
    const { session_id, round_id, bet_amount } = call.request as any;

    logger.info('🎮 Play request', {
      sessionId: session_id,
      roundId: round_id,
      betAmount: bet_amount,
    });

    const result = playGame(session_id, round_id, bet_amount);

    const response: PlayResponse = {
      success: result.success,
      roundId: result.roundId,
      winAmount: result.winAmount,
      multiplier: result.multiplier,
      sessionStats: {
        totalRounds: result.sessionStats.totalRounds,
        totalBet: result.sessionStats.totalBet,
        totalWin: result.sessionStats.totalWin,
      },
    };

    logger.info('✅ Play response', {
      roundId: round_id,
      winAmount: result.winAmount,
      multiplier: result.multiplier,
    });

    callback(null, response);
  },

  GetStats: (
    call: grpc.ServerUnaryCall<StatsRequest, StatsResponse>,
    callback: grpc.sendUnaryData<StatsResponse>
  ) => {
    const stats = getGameStats();

    const response: StatsResponse = {
      totalSessions: stats.totalSessions,
      totalRounds: stats.totalRounds,
      totalBets: stats.totalBets,
      totalWins: stats.totalWins,
      activeSessions: stats.activeSessions,
    };

    callback(null, response);
  },
};

// Запуск gRPC сервера
const GRPC_PORT = 50051;
const server = new grpc.Server();

server.addService(gameProto.GameService.service, gameServiceImpl);

server.bindAsync(
  `0.0.0.0:${GRPC_PORT}`,
  grpc.ServerCredentials.createInsecure(),
  (error: Error | null, port: number) => {
    if (error) {
      logger.error('Failed to start', { error: error.message });
      return;
    }

    logger.info('Started', {
      port,
      protocol: 'gRPC',
      status: 'Ready for gRPC requests',
    });
  }
);
