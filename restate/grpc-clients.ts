import { GrpcTransport } from '@protobuf-ts/grpc-transport';
import { ChannelCredentials } from '@grpc/grpc-js';
import { GameServiceClient } from './generated/game.client.js';
import { IntegrationServiceClient } from './generated/integration.client.js';

// Адреса gRPC серверов
const GAME_SERVER_ADDRESS =
  process.env.GAME_SERVER_ADDRESS || 'localhost:50051';
const INTEGRATION_SERVER_ADDRESS =
  process.env.INTEGRATION_SERVER_ADDRESS || 'localhost:50052';

// Создаем gRPC транспорты
const gameTransport = new GrpcTransport({
  host: GAME_SERVER_ADDRESS,
  channelCredentials: ChannelCredentials.createInsecure(),
});

const integrationTransport = new GrpcTransport({
  host: INTEGRATION_SERVER_ADDRESS,
  channelCredentials: ChannelCredentials.createInsecure(),
});

// Создаем типизированные клиенты
export const gameClient = new GameServiceClient(gameTransport);
export const integrationClient = new IntegrationServiceClient(
  integrationTransport
);

// Экспортируем для использования в тестах или для переконфигурации
export { GAME_SERVER_ADDRESS, INTEGRATION_SERVER_ADDRESS };
