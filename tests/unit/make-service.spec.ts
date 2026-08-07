import { MakeService } from '@/services/MakeService';
import { MakeRepositoryInterface } from '@/repositories/make-repository';
import { IngestionRunRepositoryInterface } from '@/repositories/ingestion-run-repository';
import { NotFoundError, ValidationError } from '@/domain/errors';

const items = [{ makeId: 1, makeName: 'A', vehicleTypes: [] }];

function buildService(overrides: Partial<MakeRepositoryInterface> = {}) {
  const makeRepository = {
    findMany: jest.fn(async () => ({ items, total: 3 })),
    findById: jest.fn(async (makeId: number) => (makeId === 1 ? items[0] : null)),
    findVehicleTypesByMakeIds: jest.fn(async () => new Map([[1, []]])),
    listVehicleTypes: jest.fn(async () => [{ typeId: 2, typeName: 'Passenger Car' }]),
    countMakes: jest.fn(async () => 3),
    saveMany: jest.fn(),
    ...overrides,
  } as unknown as MakeRepositoryInterface;

  const ingestionRunRepository = {
    findLatest: jest.fn(async () => null),
  } as unknown as IngestionRunRepositoryInterface;

  return { service: new MakeService(makeRepository, ingestionRunRepository), makeRepository };
}

describe('MakeService.listMakes', () => {
  it('aplica os defaults de paginação', async () => {
    const { service, makeRepository } = buildService();

    const result = await service.listMakes();

    expect(makeRepository.findMany).toHaveBeenCalledWith({ search: null, vehicleTypeId: null, limit: 25, offset: 0 });
    expect(result.pageInfo).toEqual({ total: 3, limit: 25, offset: 0, hasNextPage: true });
  });

  it('calcula hasNextPage corretamente na última página', async () => {
    const { service } = buildService({ findMany: jest.fn(async () => ({ items, total: 1 })) as never });
    expect((await service.listMakes()).pageInfo.hasNextPage).toBe(false);
  });

  it('normaliza search vazio para null', async () => {
    const { service, makeRepository } = buildService();
    await service.listMakes({ search: '   ' });
    expect(makeRepository.findMany).toHaveBeenCalledWith(expect.objectContaining({ search: null }));
  });

  it('rejeita limit e offset inválidos', async () => {
    const { service } = buildService();

    await expect(service.listMakes({ limit: 0 })).rejects.toThrow(ValidationError);
    await expect(service.listMakes({ limit: 201 })).rejects.toThrow(ValidationError);
    await expect(service.listMakes({ limit: 1.5 })).rejects.toThrow(ValidationError);
    await expect(service.listMakes({ offset: -1 })).rejects.toThrow(ValidationError);
  });
});

describe('MakeService.getMake', () => {
  it('retorna a montadora encontrada', async () => {
    const { service } = buildService();
    expect(await service.getMake(1)).toEqual(items[0]);
  });

  it('lança NotFoundError quando não existe', async () => {
    const { service } = buildService();
    await expect(service.getMake(999)).rejects.toThrow(NotFoundError);
  });

  it('valida o makeId', async () => {
    const { service } = buildService();
    await expect(service.getMake(-1)).rejects.toThrow(ValidationError);
  });
});

describe('MakeService — leituras auxiliares', () => {
  it('lista tipos de veículo e estatísticas', async () => {
    const { service } = buildService();

    expect(await service.listVehicleTypes()).toEqual([{ typeId: 2, typeName: 'Passenger Car' }]);
    expect(await service.getStats()).toEqual({ totalMakes: 3, latestRun: null });
    expect(await service.getVehicleTypesByMakeIds([1])).toEqual(new Map([[1, []]]));
  });
});
