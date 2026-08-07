import { ExecutionResult, GraphQLError, GraphQLFormattedError } from 'graphql';
import { MercuriusContext } from 'mercurius';
import { isAppError } from '@/domain/errors';
import { logger } from '@/infra/logger';

type ExecutionWithErrors = ExecutionResult & Required<Pick<ExecutionResult, 'errors'>>;

const PROTOCOL_ERROR_CODES = new Set([
  'MER_ERR_GQL_VALIDATION',
  'MER_ERR_GQL_QUERY_DEPTH',
  'MER_ERR_GQL_INVALID_SCHEMA',
]);

export function errorFormatter(execution: ExecutionWithErrors, context: MercuriusContext) {
  const requestId = context?.requestId;

  const errors: GraphQLFormattedError[] = [];
  let worstStatus = 200;

  for (const error of execution.errors as readonly GraphQLError[]) {
    const original = error.originalError;
    const protocolErrors = getProtocolErrors(original);

    if (protocolErrors) {
      logger.debug({ requestId, count: protocolErrors.length }, 'Query GraphQL inválida');

      worstStatus = Math.max(worstStatus, 400);

      for (const protocolError of protocolErrors) {
        errors.push({
          message: protocolError.message,
          locations: protocolError.locations,
          path: protocolError.path,
          extensions: { code: protocolError.extensions?.code ?? 'GRAPHQL_VALIDATION_FAILED' },
        });
      }

      continue;
    }

    if (isAppError(original)) {
      logger.warn(
        { requestId, code: original.code, path: error.path, context: original.context },
        'Erro de domínio no GraphQL',
      );

      worstStatus = Math.max(worstStatus, original.statusCode);
      errors.push({
        message: original.message,
        path: error.path,
        extensions: { code: original.code, ...original.context },
      });

      continue;
    }

    const httpError = getHttpError(original);

    if (httpError) {
      logger.warn({ requestId, code: httpError.code, status: httpError.statusCode }, 'Requisição recusada');

      worstStatus = Math.max(worstStatus, httpError.statusCode);
      errors.push({
        message: httpError.message,
        path: error.path,
        extensions: { code: httpError.code },
      });

      continue;
    }

    logger.error({ requestId, path: error.path, err: original ?? error }, 'Erro inesperado no GraphQL');

    worstStatus = Math.max(worstStatus, 500);
    errors.push({
      message: 'Erro interno ao processar a requisição',
      path: error.path,
      extensions: { code: 'INTERNAL_SERVER_ERROR' },
    });
  }

  return {
    statusCode: execution.data ? 200 : worstStatus,
    response: { data: execution.data ?? null, errors },
  };
}

function getHttpError(
  original: Error | undefined | null,
): { statusCode: number; code: string; message: string } | null {
  if (!original) return null;

  const { statusCode, code } = original as { statusCode?: number; code?: string };

  if (typeof statusCode !== 'number' || statusCode < 400 || statusCode >= 500) return null;

  return { statusCode, code: code ?? HTTP_ERROR_CODES[statusCode] ?? 'BAD_REQUEST', message: original.message };
}

const HTTP_ERROR_CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  413: 'PAYLOAD_TOO_LARGE',
  429: 'TOO_MANY_REQUESTS',
};

function getProtocolErrors(original: Error | undefined | null): GraphQLError[] | null {
  if (!original) return null;

  const code = (original as { code?: string }).code;

  if (!code || !PROTOCOL_ERROR_CODES.has(code)) return null;

  const nested = (original as { errors?: GraphQLError[] }).errors;

  return nested?.length ? nested : [original as unknown as GraphQLError];
}
