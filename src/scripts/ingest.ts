import { config } from '@/config/env';
import { logger } from '@/infra/logger';
import { prisma } from '@/infra/prisma';
import { registerDependencies } from '@/factories/initializator/register-factories';
import { IngestionService } from '@/services/IngestionService';

async function main(): Promise<void> {
  const container = registerDependencies({ prisma, config, logger });
  const ingestionService = container.resolve<IngestionService>('ingestionService');

  const result = await ingestionService.run();

  logger.info(result, 'Ingested result');
}

main()
  .catch((error) => {
    logger.fatal({ err: error }, 'Ingestion aborted');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
