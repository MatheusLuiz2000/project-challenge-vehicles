import { IngestionService } from '@/services/IngestionService';
import { MakeRepositoryInterface } from '@/repositories/make-repository';
import { IngestionRunRepositoryInterface } from '@/repositories/ingestion-run-repository';
import { VpicClientInterface } from '@/infra/vpic/vpic-client';
import { UpstreamRequestError } from '@/domain/errors';
import { AppConfig, loadConfig } from '@/config/env';
import { logger } from '@/infra/logger';
import { MakeWithVehicleTypes } from '@/domain/vehicle';

function buildDeps(overrides: { config?: Partial<AppConfig>; client?: Partial<VpicClientInterface> } = {}) {
  const saved: MakeWithVehicleTypes[] = [];

  const makeRepository: MakeRepositoryInterface = {
    saveMany: jest.fn(async (makes: MakeWithVehicleTypes[]) => {
      saved.push(...makes);
      const types = new Set(makes.flatMap((make) => make.vehicleTypes.map((type) => type.typeId)));
      return { makes: makes.length, types: types.size };
    }),
    findMany: jest.fn(),
    findById: jest.fn(),
    findVehicleTypesByMakeIds: jest.fn(),
    listVehicleTypes: jest.fn(),
    countMakes: jest.fn(),
  } as unknown as MakeRepositoryInterface;

  const ingestionRunRepository: IngestionRunRepositoryInterface = {
    start: jest.fn(async () => ({
      id: 'run-1',
      status: 'running' as const,
      startedAt: new Date(),
      finishedAt: null,
      makesIngested: 0,
      typesIngested: 0,
      failedMakeIds: [],
      errorMessage: null,
    })),
    finish: jest.fn(async () => ({}) as never),
    findLatest: jest.fn(),
  };

  const vpicClient: VpicClientInterface = {
    getAllMakes: jest.fn(async () => [
      { makeId: 1, makeName: 'A' },
      { makeId: 2, makeName: 'B' },
      { makeId: 3, makeName: 'C' },
    ]),
    getVehicleTypesForMake: jest.fn(async (makeId: number) => [{ typeId: 2, typeName: `T${makeId}` }]),
    ...overrides.client,
  };

  const config = { ...loadConfig(), INGEST_MAKE_LIMIT: 0, INGEST_BATCH_SIZE: 2, ...overrides.config } as AppConfig;
  const service = new IngestionService(vpicClient, makeRepository, ingestionRunRepository, config, logger);

  return { service, makeRepository, ingestionRunRepository, vpicClient, saved };
}

describe('IngestionService', () => {
  it('ingere todas as montadoras e combina com seus tipos de veículo', async () => {
    const { service, saved, ingestionRunRepository } = buildDeps();

    const result = await service.run();

    expect(result).toMatchObject({ status: 'success', makesIngested: 3, failedMakeIds: [] });
    expect(saved).toEqual([
      { makeId: 1, makeName: 'A', vehicleTypes: [{ typeId: 2, typeName: 'T1' }] },
      { makeId: 2, makeName: 'B', vehicleTypes: [{ typeId: 2, typeName: 'T2' }] },
      { makeId: 3, makeName: 'C', vehicleTypes: [{ typeId: 2, typeName: 'T3' }] },
    ]);
    expect(ingestionRunRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ status: 'success', makesIngested: 3 }),
    );
  });

  it('respeita INGEST_MAKE_LIMIT', async () => {
    const { service, saved, vpicClient } = buildDeps({ config: { INGEST_MAKE_LIMIT: 2 } });

    await service.run();

    expect(saved.map((make) => make.makeId)).toEqual([1, 2]);
    expect(vpicClient.getVehicleTypesForMake).toHaveBeenCalledTimes(2);
  });

  it('persiste em lotes do tamanho configurado', async () => {
    const { service, makeRepository } = buildDeps({ config: { INGEST_BATCH_SIZE: 2 } });

    await service.run();

    expect(makeRepository.saveMany).toHaveBeenCalledTimes(2);
  });

  it('marca a execução como parcial quando uma montadora falha, sem abortar as demais', async () => {
    const { service, saved, ingestionRunRepository } = buildDeps({
      client: {
        getVehicleTypesForMake: jest.fn(async (makeId: number) => {
          if (makeId === 2) throw new UpstreamRequestError('boom', { makeId });
          return [{ typeId: 5, typeName: 'OK' }];
        }),
      },
    });

    const result = await service.run();

    expect(result.status).toBe('partial');
    expect(result.failedMakeIds).toEqual([2]);
    expect(saved).toHaveLength(3);
    expect(saved.find((make) => make.makeId === 2)?.vehicleTypes).toEqual([]);
    expect(ingestionRunRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ status: 'partial', failedMakeIds: [2] }),
    );
  });

  it('aborta e registra falha quando /getallmakes não responde', async () => {
    const { service, ingestionRunRepository } = buildDeps({
      client: { getAllMakes: jest.fn(async () => Promise.reject(new UpstreamRequestError('offline', {}))) },
    });

    await expect(service.run()).rejects.toThrow(UpstreamRequestError);
    expect(ingestionRunRepository.finish).toHaveBeenCalledWith(
      'run-1',
      expect.objectContaining({ status: 'failed', errorMessage: 'offline' }),
    );
  });

  it('propaga falha do datastore', async () => {
    const { service, makeRepository } = buildDeps();
    (makeRepository.saveMany as jest.Mock).mockRejectedValueOnce(new Error('disco cheio'));

    await expect(service.run()).rejects.toThrow('disco cheio');
  });
});
