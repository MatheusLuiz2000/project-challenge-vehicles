export type VehicleType = {
  typeId: number;
  typeName: string;
};

export type Make = {
  makeId: number;
  makeName: string;
};

export type MakeWithVehicleTypes = Make & {
  vehicleTypes: VehicleType[];
};

export type PageInfo = {
  total: number;
  limit: number;
  offset: number;
  hasNextPage: boolean;
};

export type Paginated<T> = {
  items: T[];
  pageInfo: PageInfo;
};
