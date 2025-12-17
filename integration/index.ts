import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import {
  openRound,
  closeRound,
  refundRound,
  getIntegrationStats,
  FAILURE_RATE,
} from './integration-logic.js';
import { logger } from './logger.js';

// Типы для gRPC service definition
interface IntegrationServiceDefinition {
  IntegrationService: {
    service: grpc.ServiceDefinition;
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Загружаем proto файл
const PROTO_PATH = join(__dirname, './proto/integration.proto');
const packageDefinition = protoLoader.loadSync(PROTO_PATH, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const protoDescriptor = grpc.loadPackageDefinition(packageDefinition);
const integrationProto =
  protoDescriptor.integration as unknown as IntegrationServiceDefinition;

// gRPC Service Implementation
const grpcServiceImpl = {
  OpenRound: (call: any, callback: any) => {
    const { round_id, session_id, player_id, bet_amount } = call.request;

    logger.info('🎮 Opening round', {
      roundId: round_id,
      sessionId: session_id,
      playerId: player_id,
      betAmount: bet_amount,
    });

    try {
      const result = openRound(round_id, session_id, player_id, bet_amount);
      logger.info('✅ Round opened successfully', {
        roundId: round_id,
      });
      callback(null, {
        success: result.success,
        round_id: result.roundId,
        message: result.message,
      });
    } catch (error: any) {
      logger.warn('❌ Failed to open round', {
        roundId: round_id,
        error: error.message,
      });
      error.code = grpc.status.UNAVAILABLE;
      callback(error);
    }
  },

  CloseRound: (call: any, callback: any) => {
    const { round_id, session_id, player_id, bet_amount, win_amount } =
      call.request;

    logger.info('🔒 Closing round', {
      roundId: round_id,
      sessionId: session_id,
      playerId: player_id,
      betAmount: bet_amount,
      winAmount: win_amount,
    });

    try {
      const result = closeRound(
        round_id,
        session_id,
        player_id,
        bet_amount,
        win_amount
      );
      logger.info('✅ Round closed successfully', {
        roundId: round_id,
        winAmount: win_amount,
      });
      callback(null, {
        success: result.success,
        round_id: result.roundId,
        message: result.message,
      });
    } catch (error: any) {
      logger.warn('❌ Failed to close round', {
        roundId: round_id,
        error: error.message,
      });

      if (error.isNotFound) {
        error.code = grpc.status.NOT_FOUND;
      } else if (error.isAlreadyExists) {
        error.code = grpc.status.ALREADY_EXISTS;
      } else {
        error.code = grpc.status.UNAVAILABLE;
      }
      callback(error);
    }
  },

  Refund: (call: any, callback: any) => {
    const { round_id, session_id, player_id, amount } = call.request;

    logger.info('💰 Processing refund', {
      roundId: round_id,
      sessionId: session_id,
      playerId: player_id,
      amount,
    });

    try {
      const result = refundRound(round_id, session_id, player_id, amount);
      logger.info('✅ Refund processed successfully', {
        roundId: round_id,
        amount,
      });
      callback(null, {
        success: result.success,
        round_id: result.roundId,
        message: result.message,
      });
    } catch (error: any) {
      logger.warn('❌ Failed to process refund', {
        roundId: round_id,
        error: error.message,
      });

      if (error.isNotFound) {
        error.code = grpc.status.NOT_FOUND;
      } else if (error.isAlreadyExists) {
        error.code = grpc.status.ALREADY_EXISTS;
      } else {
        error.code = grpc.status.UNAVAILABLE;
      }
      callback(error);
    }
  },

  GetStats: (call: any, callback: any) => {
    const stats = getIntegrationStats();

    callback(null, {
      total_requests: stats.totalRequests,
      successful_requests: stats.successfulRequests,
      failed_requests: stats.failedRequests,
      refund_requests: stats.refundRequests,
      total_rounds: stats.totalRounds,
      open_rounds: stats.openRounds,
      closed_rounds: stats.closedRounds,
      refunded_rounds: stats.refundedRounds,
    });
  },
};

// Запуск gRPC сервера
const GRPC_PORT = 50052;
const server = new grpc.Server();

server.addService(integrationProto.IntegrationService.service, grpcServiceImpl);

server.bindAsync(
  `0.0.0.0:${GRPC_PORT}`,
  grpc.ServerCredentials.createInsecure(),
  (error: Error | null, port: number) => {
    if (error) {
      logger.error('Failed to start', {
        error: error.message,
      });
      return;
    }

    logger.info('Started', {
      port,
      protocol: 'gRPC',
      status: 'Ready for gRPC requests',
      failureRate: `${FAILURE_RATE * 100}%`,
    });
  }
);
