import { MakeRepositoryInterface } from '@/repositories/make-repository';
import { IngestionRunRepositoryInterface } from '@/repositories/ingestion-run-repository';
import { Make, Paginated, VehicleType } from '@/domain/vehicle';
import { NotFoundError, ValidationError } from '@/domain/errors';

export const MAX_PAGE_SIZE = 200;

export type ListMakesInput = {
  search?: string | null;
  vehicleTypeId?: number | null;
  limit?: number | null;
  offset?: number | null;
};

export class MakeService {
  constructor(
    private readonly makeRepository: MakeRepositoryInterface,
    private readonly ingestionRunRepository: IngestionRunRepositoryInterface,
  ) {}

  async listMakes(input: ListMakesInput = {}): Promise<Paginated<Make>> {
    const limit = input.limit ?? 25;
    const offset = input.offset ?? 0;

    if (!Number.isInteger(limit) || limit < 1 || limit > MAX_PAGE_SIZE) {
      throw new ValidationError(`"Limit should be an integer between 1 and ${MAX_PAGE_SIZE}"`, { limit });
    }

    if (!Number.isInteger(offset) || offset < 0) {
      throw new ValidationError(`"offset" should be an integer >= 0`, { offset });
    }

    const search = input.search?.trim() || null;
    const { items, total } = await this.makeRepository.findMany({
      search,
      vehicleTypeId: input.vehicleTypeId ?? null,
      limit,
      offset,
    });

    return { items, pageInfo: { total, limit, offset, hasNextPage: offset + items.length < total } };
  }

  async getMake(makeId: number): Promise<Make> {
    if (!Number.isInteger(makeId) || makeId <= 0) {
      throw new ValidationError(`"makeId" should be a positive integer`, { makeId });
    }

    const make = await this.makeRepository.findById(makeId);

    if (!make) throw new NotFoundError('Make not found', { makeId });

    return make;
  }

  async listVehicleTypes(): Promise<VehicleType[]> {
    return await this.makeRepository.listVehicleTypes();
  }

  async getVehicleTypesByMakeIds(makeIds: number[]): Promise<Map<number, VehicleType[]>> {
    return await this.makeRepository.findVehicleTypesByMakeIds(makeIds);
  }

  async getStats() {
    const [totalMakes, latestRun] = await Promise.all([
      this.makeRepository.countMakes(),
      this.ingestionRunRepository.findLatest(),
    ]);

    return { totalMakes, latestRun };
  }
}
