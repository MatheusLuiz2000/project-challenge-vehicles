import { IngestionRun as IngestionRunRow, PrismaClient } from '@prisma/client';
import {
  IngestionRun,
  IngestionRunCompletion,
  IngestionRunRepositoryInterface,
} from '@/repositories/ingestion-run-repository';
import { PersistenceError } from '@/domain/errors';

export class IngestionRunRepository implements IngestionRunRepositoryInterface {
  constructor(private readonly prisma: PrismaClient) {}

  async start(): Promise<IngestionRun> {
    try {
      const row = await this.prisma.ingestionRun.create({ data: { status: 'running' } });
      return toDomain(row);
    } catch (error) {
      throw new PersistenceError('Falha ao registrar início da ingestão', {}, error);
    }
  }

  async finish(id: string, result: IngestionRunCompletion): Promise<IngestionRun> {
    try {
      const row = await this.prisma.ingestionRun.update({
        where: { id },
        data: {
          status: result.status,
          finishedAt: new Date(),
          makesIngested: result.makesIngested,
          typesIngested: result.typesIngested,
          failedMakeIds: result.failedMakeIds,
          errorMessage: result.errorMessage ?? null,
        },
      });

      return toDomain(row);
    } catch (error) {
      throw new PersistenceError('Falha ao registrar fim da ingestão', { id }, error);
    }
  }

  async findLatest(): Promise<IngestionRun | null> {
    try {
      const row = await this.prisma.ingestionRun.findFirst({ orderBy: { startedAt: 'desc' } });
      return row ? toDomain(row) : null;
    } catch (error) {
      throw new PersistenceError('Falha ao consultar execuções de ingestão', {}, error);
    }
  }
}

function toDomain(row: IngestionRunRow): IngestionRun {
  return {
    id: row.id,
    status: row.status,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    makesIngested: row.makesIngested,
    typesIngested: row.typesIngested,
    failedMakeIds: row.failedMakeIds,
    errorMessage: row.errorMessage,
  };
}
