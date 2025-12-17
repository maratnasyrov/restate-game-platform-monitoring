import express, { Request, Response } from 'express';
import * as clients from '@restatedev/restate-sdk-clients';
import fs from 'fs';
import path from 'path';
import spdy from 'spdy';

const app = express();
app.use(express.json());

// Статическая раздача файлов из public
app.use(express.static(path.join(process.cwd(), 'public')));

const RESTATE_URL = 'http://localhost:8080'; // Restate server (ingress)

// Restate SDK client - автоматически использует HTTP/2
const restateClient = clients.connect({ url: RESTATE_URL });

// Простой структурированный logger
const logger = {
  info: (message: string, data?: object) => {
    console.log(
      JSON.stringify({
        level: 'INFO',
        time: new Date().toISOString(),
        message,
        ...data,
      })
    );
  },
  warn: (message: string, data?: object) => {
    console.warn(
      JSON.stringify({
        level: 'WARN',
        time: new Date().toISOString(),
        message,
        ...data,
      })
    );
  },
  error: (message: string, data?: object) => {
    console.error(
      JSON.stringify({
        level: 'ERROR',
        time: new Date().toISOString(),
        message,
        ...data,
      })
    );
  },
};

interface CreateSessionRequest {
  playerId: string;
  initialBalance?: number;
}

interface BetRequest {
  sessionId: string;
  playerId: string;
  betAmount: number;
}

// Главная страница
app.get('/', (req: Request, res: Response) => {
  res.sendFile(path.join(process.cwd(), 'public', 'index.html'));
});

// Создание сессии
app.post(
  '/api/session/create',
  async (req: Request<{}, {}, CreateSessionRequest>, res: Response) => {
    try {
      const { playerId, initialBalance } = req.body;
      const sessionId = `session_${playerId}_${Date.now()}`;

      logger.info('[API Gateway] 👤 Creating session', {
        playerId,
        initialBalance: initialBalance || 1000,
      });

      // Используем Restate SDK client (автоматически HTTP/2)
      await restateClient
        .objectClient<any>({ name: 'sessionObject' }, sessionId)
        .create({ playerId, initialBalance });

      logger.info('[API Gateway] ✅ Session created', { sessionId });
      res.json({ sessionId });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      logger.error('[API Gateway] ❌ Error creating session', {
        error: errorMessage,
      });
      res.status(500).json({ error: errorMessage });
    }
  }
);

// Сделать ставку
app.post(
  '/api/bet',
  async (req: Request<{}, {}, BetRequest>, res: Response) => {
    try {
      const { sessionId, playerId, betAmount } = req.body;

      logger.info('[API Gateway] 🎲 Placing bet', {
        sessionId,
        playerId,
        betAmount,
      });

      if (!sessionId) {
        logger.warn('[API Gateway] ❌ Missing sessionId in request');
        return res.status(400).json({ error: 'sessionId is required' });
      }

      // Создаем уникальный ID для каждой ставки (workflow key)
      const betId = `bet_${sessionId}_${Date.now()}_${Math.random()
        .toString(36)
        .substring(7)}`;

      // Используем Restate SDK client для workflow (автоматически HTTP/2)
      const handle = (await restateClient
        .workflowClient<any>({ name: 'betWorkflow' }, betId)
        .workflowSubmit({
          sessionId,
          playerId,
          betAmount,
        })) as clients.WorkflowSubmission<any>;

      // Ждем результата workflow
      const result = await restateClient.result(handle);

      logger.info('[API Gateway] ✅ Bet response', {
        betId,
        result,
      });

      res.json(result);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      logger.error('[API Gateway] ❌ Error placing bet', {
        error: errorMessage,
      });
      res.status(500).json({ error: errorMessage });
    }
  }
);

// Получить баланс
app.get(
  '/api/session/:sessionId/balance',
  async (req: Request, res: Response) => {
    try {
      // Используем Restate SDK client (автоматически HTTP/2)
      const balance = await restateClient
        .objectClient<any>({ name: 'sessionObject' }, req.params.sessionId)
        .getBalance();

      res.json({ balance });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      res.status(500).json({ error: errorMessage });
    }
  }
);

const PORT = 3333;

const server = spdy.createServer(
  {
    key: fs.readFileSync('./localhost-key.pem'),
    cert: fs.readFileSync('./localhost-cert.pem'),
  },
  app
);

server.listen(PORT, () => {
  logger.info('[API Gateway] Started with HTTP/2', {
    port: PORT,
    url: `https://localhost:${PORT}`,
    protocol: 'HTTP/2',
    restateUrl: RESTATE_URL,
  });
});
