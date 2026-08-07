import { AwilixContainer, asClass, asValue } from 'awilix';
import { diContainer, fastifyAwilixPlugin } from '@fastify/awilix';
import { PrismaClient } from '@prisma/client';
import { AppConfig } from '@/config/env';
import { Logger } from '@/infra/logger';
import { MakeRepository } from '@/repositories/prisma/MakeRepository';
import { IngestionRunRepository } from '@/repositories/prisma/IngestionRunRepository';
import { MakeService } from '@/services/MakeService';
import { IngestionService } from '@/services/IngestionService';
import { FetchLike, VpicClient } from '@/infra/vpic/vpic-client';
import type { AppInstance } from '@/app';

export type Dependencies = {
  prisma: PrismaClient;
  config: AppConfig;
  logger: Logger;

  fetchFn?: FetchLike;
};

export function registerDependencies(deps: Dependencies): AwilixContainer {
  diContainer.register({
    prisma: asValue(deps.prisma),
    config: asValue(deps.config),
    logger: asValue(deps.logger),
    fetchFn: asValue<FetchLike>(deps.fetchFn ?? ((input, init) => globalThis.fetch(input, init))),
    makeRepository: asClass(MakeRepository).singleton().classic(),
    ingestionRunRepository: asClass(IngestionRunRepository).singleton().classic(),
    vpicClient: asClass(VpicClient).singleton().classic(),
    makeService: asClass(MakeService).singleton().classic(),
    ingestionService: asClass(IngestionService).singleton().classic(),
  });

  return diContainer;
}

export async function registerFactories(fastify: AppInstance, deps: Dependencies): Promise<void> {
  await fastify.register(fastifyAwilixPlugin, {
    disposeOnClose: true,
    disposeOnResponse: false,
    strictBooleanEnforced: true,
  });

  registerDependencies(deps);
}
