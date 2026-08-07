import { Make, MakeWithVehicleTypes, VehicleType } from '@/domain/vehicle';

export type MakeFilter = {
  search?: string | null;
  vehicleTypeId?: number | null;
  limit: number;
  offset: number;
};

export interface MakeRepositoryInterface {
  saveMany(makes: MakeWithVehicleTypes[]): Promise<{ makes: number; types: number }>;
  findMany(filter: MakeFilter): Promise<{ items: Make[]; total: number }>;
  findById(makeId: number): Promise<Make | null>;
  findVehicleTypesByMakeIds(makeIds: number[]): Promise<Map<number, VehicleType[]>>;
  listVehicleTypes(): Promise<VehicleType[]>;
  countMakes(): Promise<number>;
}
