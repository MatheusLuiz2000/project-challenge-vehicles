import { FastifyRequest } from 'fastify';
import { MakeService } from '@/services/MakeService';

declare module 'mercurius' {
  interface MercuriusContext {
    makeService: MakeService;
    requestId: string;
  }
}

export type GraphQLContext = {
  makeService: MakeService;
  requestId: string;
};

export function buildContext() {
  return async (request: FastifyRequest): Promise<GraphQLContext> => ({
    makeService: request.diScope.resolve<MakeService>('makeService'),
    requestId: request.id,
  });
}
