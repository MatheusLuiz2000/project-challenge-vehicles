import { Prisma, PrismaClient } from '@prisma/client';
import { MakeFilter, MakeRepositoryInterface } from '@/repositories/make-repository';
import { Make, MakeWithVehicleTypes, VehicleType } from '@/domain/vehicle';
import { PersistenceError } from '@/domain/errors';

export class MakeRepository implements MakeRepositoryInterface {
  constructor(private readonly prisma: PrismaClient) {}

  async saveMany(makes: MakeWithVehicleTypes[]): Promise<{ makes: number; types: number }> {
    if (makes.length === 0) return { makes: 0, types: 0 };

    const vehicleTypes = new Map<number, VehicleType>();
    const linkMakeIds: number[] = [];
    const linkTypeIds: number[] = [];

    for (const make of makes) {
      for (const type of make.vehicleTypes) {
        vehicleTypes.set(type.typeId, type);
        linkMakeIds.push(make.makeId);
        linkTypeIds.push(type.typeId);
      }
    }

    const makeIds = makes.map((make) => make.makeId);
    const makeNames = makes.map((make) => make.makeName);
    const typeIds = [...vehicleTypes.keys()];
    const typeNames = [...vehicleTypes.values()].map((type) => type.typeName);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const savedMakes = await tx.$executeRaw`
          INSERT INTO makes (make_id, make_name, updated_at)
          SELECT source.make_id, source.make_name, NOW()
          FROM UNNEST(${makeIds}::int[], ${makeNames}::text[]) AS source(make_id, make_name)
          ON CONFLICT (make_id) DO UPDATE
            SET make_name = EXCLUDED.make_name, updated_at = NOW()
        `;

        if (typeIds.length > 0) {
          await tx.$executeRaw`
            INSERT INTO vehicle_types (type_id, type_name, updated_at)
            SELECT source.type_id, source.type_name, NOW()
            FROM UNNEST(${typeIds}::int[], ${typeNames}::text[]) AS source(type_id, type_name)
            ON CONFLICT (type_id) DO UPDATE
              SET type_name = EXCLUDED.type_name, updated_at = NOW()
          `;
        }

        await tx.makeVehicleType.deleteMany({ where: { makeId: { in: makeIds } } });

        if (linkMakeIds.length > 0) {
          await tx.$executeRaw`
            INSERT INTO make_vehicle_types (make_id, type_id)
            SELECT source.make_id, source.type_id
            FROM UNNEST(${linkMakeIds}::int[], ${linkTypeIds}::int[]) AS source(make_id, type_id)
            ON CONFLICT DO NOTHING
          `;
        }

        return { makes: savedMakes, types: vehicleTypes.size };
      });
    } catch (error) {
      throw new PersistenceError('Failed to save makes in the datastore', { batchSize: makes.length }, error);
    }
  }

  async findMany({ search, vehicleTypeId, limit, offset }: MakeFilter) {
    const where: Prisma.MakeWhereInput = {
      ...(search ? { makeName: { contains: search, mode: Prisma.QueryMode.insensitive } } : {}),
      ...(vehicleTypeId ? { vehicleTypes: { some: { typeId: vehicleTypeId } } } : {}),
    };

    try {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.make.findMany({
          where,
          orderBy: { makeId: 'asc' },
          skip: offset,
          take: limit,
        }),
        this.prisma.make.count({ where }),
      ]);

      return { items: rows.map(toDomain), total };
    } catch (error) {
      throw new PersistenceError('Failed to query makes', { search, vehicleTypeId, limit, offset }, error);
    }
  }

  async findById(makeId: number): Promise<Make | null> {
    try {
      const row = await this.prisma.make.findUnique({ where: { makeId } });
      return row ? toDomain(row) : null;
    } catch (error) {
      throw new PersistenceError('Failed to query make', { makeId }, error);
    }
  }

  async findVehicleTypesByMakeIds(makeIds: number[]): Promise<Map<number, VehicleType[]>> {
    const grouped = new Map<number, VehicleType[]>(makeIds.map((makeId) => [makeId, []]));

    if (makeIds.length === 0) return grouped;

    try {
      const rows = await this.prisma.makeVehicleType.findMany({
        where: { makeId: { in: makeIds } },
        include: { vehicleType: true },
        orderBy: { typeId: 'asc' },
      });

      for (const row of rows) {
        grouped.get(row.makeId)?.push({ typeId: row.vehicleType.typeId, typeName: row.vehicleType.typeName });
      }

      return grouped;
    } catch (error) {
      throw new PersistenceError('Failed to load vehicle types', { makeIds: makeIds.length }, error);
    }
  }

  async listVehicleTypes(): Promise<VehicleType[]> {
    try {
      const rows = await this.prisma.vehicleType.findMany({ orderBy: { typeId: 'asc' } });
      return rows.map((row) => ({ typeId: row.typeId, typeName: row.typeName }));
    } catch (error) {
      throw new PersistenceError('Failed to list vehicle types', {}, error);
    }
  }

  async countMakes(): Promise<number> {
    try {
      return await this.prisma.make.count();
    } catch (error) {
      throw new PersistenceError('Failed to count makes', {}, error);
    }
  }
}

function toDomain(row: { makeId: number; makeName: string }): Make {
  return { makeId: row.makeId, makeName: row.makeName };
}
