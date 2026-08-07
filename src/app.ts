import fastify, {
  FastifyError,
  FastifyInstance,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
} from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import rateLimit from '@fastify/rate-limit';
import mercurius from 'mercurius';
import { NoSchemaIntrospectionCustomRule } from 'graphql';
import { PrismaClient } from '@prisma/client';
import { AppConfig, config as defaultConfig } from '@/config/env';
import { Logger, logger as defaultLogger } from '@/infra/logger';
import { prisma as defaultPrisma } from '@/infra/prisma';
import { registerFactories } from '@/factories/initializator/register-factories';
import { typeDefs } from '@/graphql/schema';
import { loaders, resolvers } from '@/graphql/resolvers';
import { buildContext } from '@/graphql/context';
import { errorFormatter } from '@/graphql/error-formatter';
import { FetchLike } from '@/infra/vpic/vpic-client';
import { isAppError } from '@/domain/errors';
import { MakeService } from '@/services/MakeService';

export type AppInstance = FastifyInstance<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  Logger
>;

export type BuildAppOptions = {
  config?: AppConfig;
  logger?: Logger;
  prisma?: PrismaClient;
  fetchFn?: FetchLike;
};

export async function buildApp(options: BuildAppOptions = {}): Promise<AppInstance> {
  const config = options.config ?? defaultConfig;
  const logger = options.logger ?? defaultLogger;
  const prisma = options.prisma ?? defaultPrisma;

  const app = fastify({ loggerInstance: logger, disableRequestLogging: false });

  await registerFactories(app, { prisma, config, logger, fetchFn: options.fetchFn });

  await app.register(sensible);
  await app.register(cors, { origin: true });
  await app.register(helmet, {
    contentSecurityPolicy: config.isProduction,
  });

  if (config.GRAPHIQL_ENABLED) {
    const graphiqlCsp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' https://unpkg.com",
      "style-src 'self' 'unsafe-inline' https://unpkg.com",
      "font-src 'self' data: https://unpkg.com",
      "img-src 'self' data:",
      "connect-src 'self'",
    ].join(';');

    app.addHook('onSend', async (request, reply) => {
      if (request.url.startsWith('/graphiql')) {
        reply.raw.setHeader('content-security-policy', graphiqlCsp);
      }
    });
  }

  app.addHook('onRoute', (route) => {
    if (route.path !== '/graphql') return;

    route.config = {
      ...route.config,
      rateLimit: { max: config.RATE_LIMIT_MAX, timeWindow: config.RATE_LIMIT_WINDOW_MS },
    };
  });

  await app.register(rateLimit, {
    global: false,
    max: config.RATE_LIMIT_MAX,
    timeWindow: config.RATE_LIMIT_WINDOW_MS,
  });

  await app.register(mercurius, {
    schema: typeDefs,
    resolvers,
    loaders,
    context: buildContext(),
    graphiql: config.GRAPHIQL_ENABLED,
    path: '/graphql',
    errorFormatter,

    queryDepth: config.GRAPHQL_MAX_DEPTH,
    validationRules: config.GRAPHQL_INTROSPECTION_ENABLED ? [] : [NoSchemaIntrospectionCustomRule],

    jit: config.isTest ? 0 : 1,
    cache: !config.isTest,
  });

  app.get('/health', async (_request, reply) => {
    try {
      const makeService = app.diContainer.resolve<MakeService>('makeService');
      const { totalMakes, latestRun } = await makeService.getStats();

      return reply.send({
        status: 'ok',
        uptime: process.uptime(),
        datastore: 'reachable',
        totalMakes,
        lastIngestion: latestRun?.status ?? null,
      });
    } catch (error) {
      app.log.error({ err: error }, 'Health check failed');
      return reply.status(503).send({ status: 'degraded', datastore: 'unreachable' });
    }
  });

  app.setErrorHandler((error: FastifyError, request, reply) => {
    if (isAppError(error)) {
      request.log.warn({ code: error.code, context: error.context }, error.message);
      return reply.status(error.statusCode).send({ code: error.code, message: error.message });
    }

    request.log.error({ err: error }, 'Error HTTP not handled by GraphQL');

    const statusCode = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    return reply
      .status(statusCode)
      .send({ code: 'INTERNAL_SERVER_ERROR', message: statusCode >= 500 ? 'Internal error' : error.message });
  });

  return app;
}
