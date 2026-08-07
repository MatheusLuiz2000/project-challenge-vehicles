import { config } from '@/config/env';
import { logger } from '@/infra/logger';
import { prisma } from '@/infra/prisma';
import { buildApp } from '@/app';
import { IngestionService } from '@/services/IngestionService';
import { toErrorMessage } from '@/domain/errors';

async function start(): Promise<void> {
  logger.info(
    { nodeEnv: config.NODE_ENV, port: config.PORT, ingestOnStartup: config.INGEST_ON_STARTUP },
    'Iniciando o serviço',
  );

  const app = await buildApp();

  if (config.INGEST_ON_STARTUP) {
    const ingestionService = app.diContainer.resolve<IngestionService>('ingestionService');

    ingestionService.run().catch((error) => logger.error({ err: error }, 'Ingestão de startup falhou'));
  }

  await app.listen({ port: config.PORT, host: config.HOST });

  logger.info({ url: `http://${config.HOST}:${config.PORT}/graphql` }, 'Serviço pronto');

  const shutdown = async (signal: NodeJS.Signals) => {
    logger.info({ signal }, 'Encerrando o serviço');

    try {
      await app.close();
      await prisma.$disconnect();
      logger.info({ signal }, 'Serviço encerrado com sucesso');
      process.exit(0);
    } catch (error) {
      logger.error({ signal, err: error }, 'Falha ao encerrar o serviço');
      process.exit(1);
    }
  };

  (['SIGINT', 'SIGTERM'] as NodeJS.Signals[]).forEach((signal) => {
    process.once(signal, () => void shutdown(signal));
  });
}

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled rejection');
  process.exit(1);
});

process.on('uncaughtException', (error) => {
  logger.fatal({ err: error }, 'Uncaught exception');
  process.exit(1);
});

start().catch((error) => {
  logger.fatal({ err: error, message: toErrorMessage(error) }, 'Falha ao iniciar o serviço');
  process.exit(1);
});
