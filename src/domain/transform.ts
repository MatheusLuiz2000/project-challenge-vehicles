import { Make, MakeWithVehicleTypes, VehicleType } from '@/domain/vehicle';
import { TransformationError } from '@/domain/errors';

type UnknownRecord = Record<string, unknown>;

export function ensureArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireResults(parsed: unknown, source: string): UnknownRecord {
  if (!isRecord(parsed) || !isRecord(parsed.Response)) {
    throw new TransformationError(`Answer from ${source} is invalid`, { source });
  }

  const { Results } = parsed.Response;

  if (Results === undefined || Results === null || Results === '') return {};

  if (!isRecord(Results)) {
    throw new TransformationError(`Answer from ${source} has invalid <Results>`, { source });
  }

  return Results;
}

function toId(value: unknown, field: string, source: string): number {
  const parsed = typeof value === 'number' ? value : Number(String(value ?? '').trim());

  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new TransformationError(`Field "${field}" is invalid in the vPIC payload`, { source, received: value });
  }

  return parsed;
}

function toName(value: unknown, field: string, source: string): string {
  const name = String(value ?? '').trim();

  if (!name) {
    throw new TransformationError(`Field "${field}" is empty in the vPIC payload`, { source });
  }

  return name;
}

export function toMakes(parsed: unknown): Make[] {
  const results = requireResults(parsed, 'getallmakes');
  const rows = ensureArray(results.AllVehicleMakes as UnknownRecord | UnknownRecord[]);

  const byId = new Map<number, Make>();

  for (const row of rows) {
    if (!isRecord(row)) {
      throw new TransformationError('Invalid <AllVehicleMakes> item', { source: 'getallmakes', received: row });
    }

    const makeId = toId(row.Make_ID, 'Make_ID', 'getallmakes');
    byId.set(makeId, { makeId, makeName: toName(row.Make_Name, 'Make_Name', 'getallmakes') });
  }

  return [...byId.values()];
}

export function toVehicleTypes(parsed: unknown): VehicleType[] {
  const results = requireResults(parsed, 'GetVehicleTypesForMakeId');
  const rows = ensureArray(results.VehicleTypesForMakeIds as UnknownRecord | UnknownRecord[]);

  const byId = new Map<number, VehicleType>();

  for (const row of rows) {
    if (!isRecord(row)) {
      throw new TransformationError('Item <VehicleTypesForMakeIds> inválido', {
        source: 'GetVehicleTypesForMakeId',
        received: row,
      });
    }

    const typeId = toId(row.VehicleTypeId, 'VehicleTypeId', 'GetVehicleTypesForMakeId');
    byId.set(typeId, {
      typeId,
      typeName: toName(row.VehicleTypeName, 'VehicleTypeName', 'GetVehicleTypesForMakeId'),
    });
  }

  return [...byId.values()];
}

export function combine(makes: Make[], typesByMakeId: Map<number, VehicleType[]>): MakeWithVehicleTypes[] {
  return makes.map((make) => ({
    makeId: make.makeId,
    makeName: make.makeName,
    vehicleTypes: typesByMakeId.get(make.makeId) ?? [],
  }));
}
