import { AppConfig } from '@/config/env';
import { Logger } from '@/infra/logger';
import { VpicClientInterface } from '@/infra/vpic/vpic-client';
import { MakeRepositoryInterface } from '@/repositories/make-repository';
import { IngestionRunRepositoryInterface, IngestionRunStatus } from '@/repositories/ingestion-run-repository';
import { combine } from '@/domain/transform';
import { chunk, mapWithConcurrency } from '@/domain/concurrency';
import { MakeWithVehicleTypes, VehicleType } from '@/domain/vehicle';
import { toErrorMessage } from '@/domain/errors';

export type IngestionResult = {
  runId: string;
  status: IngestionRunStatus;
  makesIngested: number;
  typesIngested: number;
  failedMakeIds: number[];
  durationMs: number;
};

export class IngestionService {
  constructor(
    private readonly vpicClient: VpicClientInterface,
    private readonly makeRepository: MakeRepositoryInterface,
    private readonly ingestionRunRepository: IngestionRunRepositoryInterface,
    private readonly config: AppConfig,
    private readonly logger: Logger,
  ) {}

  async run(): Promise<IngestionResult> {
    const startedAt = Date.now();
    const run = await this.ingestionRunRepository.start();

    this.logger.info({ runId: run.id, limit: this.config.INGEST_MAKE_LIMIT }, 'Ingestão iniciada');

    try {
      const allMakes = await this.vpicClient.getAllMakes();
      const makes = this.config.INGEST_MAKE_LIMIT > 0 ? allMakes.slice(0, this.config.INGEST_MAKE_LIMIT) : allMakes;

      this.logger.info({ runId: run.id, available: allMakes.length, selected: makes.length }, 'Montadoras obtidas');

      const failedMakeIds: number[] = [];
      const typesByMakeId = new Map<number, VehicleType[]>();

      await mapWithConcurrency(makes, this.config.INGEST_CONCURRENCY, async (make) => {
        try {
          typesByMakeId.set(make.makeId, await this.vpicClient.getVehicleTypesForMake(make.makeId));
        } catch (error) {
          failedMakeIds.push(make.makeId);
          this.logger.error(
            { runId: run.id, makeId: make.makeId, makeName: make.makeName, err: error },
            'Failed to get vehicle types; make will be saved without types',
          );
        }
      });

      const combined = combine(makes, typesByMakeId);
      const { makesIngested, typesIngested } = await this.persist(combined, run.id);

      const status: IngestionRunStatus = failedMakeIds.length > 0 ? 'partial' : 'success';

      await this.ingestionRunRepository.finish(run.id, {
        status,
        makesIngested,
        typesIngested,
        failedMakeIds,
      });

      const result: IngestionResult = {
        runId: run.id,
        status,
        makesIngested,
        typesIngested,
        failedMakeIds,
        durationMs: Date.now() - startedAt,
      };

      this.logger.info({ ...result }, 'Ingested finished');

      return result;
    } catch (error) {
      const errorMessage = toErrorMessage(error);

      this.logger.error({ runId: run.id, err: error }, 'Ingestion failed');

      await this.ingestionRunRepository
        .finish(run.id, { status: 'failed', makesIngested: 0, typesIngested: 0, failedMakeIds: [], errorMessage })
        .catch((finishError) =>
          this.logger.error({ runId: run.id, err: finishError }, 'Failed to register ingestion error'),
        );

      throw error;
    }
  }

  private async persist(makes: MakeWithVehicleTypes[], runId: string) {
    let makesIngested = 0;
    const typeIds = new Set<number>();

    for (const [index, batch] of chunk(makes, this.config.INGEST_BATCH_SIZE).entries()) {
      const saved = await this.makeRepository.saveMany(batch);
      makesIngested += saved.makes;

      for (const make of batch) {
        for (const type of make.vehicleTypes) typeIds.add(type.typeId);
      }

      this.logger.debug({ runId, batch: index + 1, size: batch.length }, 'Persisted batch of makes and vehicle types');
    }

    return { makesIngested, typesIngested: typeIds.size };
  }
}
