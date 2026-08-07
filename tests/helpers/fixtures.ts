import { FetchLike } from '@/infra/vpic/vpic-client';

export const ALL_MAKES_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Response xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Count>3</Count>
  <Message>Response returned successfully</Message>
  <Results>
    <AllVehicleMakes><Make_ID>440</Make_ID><Make_Name>ASTON MARTIN</Make_Name></AllVehicleMakes>
    <AllVehicleMakes><Make_ID>441</Make_ID><Make_Name>TESLA</Make_Name></AllVehicleMakes>
    <AllVehicleMakes><Make_ID>442</Make_ID><Make_Name>HARLEY-DAVIDSON</Make_Name></AllVehicleMakes>
  </Results>
</Response>`;

export const VEHICLE_TYPES_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Response xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Count>2</Count>
  <Message>Response returned successfully</Message>
  <SearchCriteria>Make ID: 440</SearchCriteria>
  <Results>
    <VehicleTypesForMakeIds><VehicleTypeId>2</VehicleTypeId><VehicleTypeName>Passenger Car</VehicleTypeName></VehicleTypesForMakeIds>
    <VehicleTypesForMakeIds><VehicleTypeId>7</VehicleTypeId><VehicleTypeName>Multipurpose Passenger Vehicle (MPV)</VehicleTypeName></VehicleTypesForMakeIds>
  </Results>
</Response>`;

export const SINGLE_VEHICLE_TYPE_XML = `<Response>
  <Count>1</Count>
  <Results>
    <VehicleTypesForMakeIds><VehicleTypeId>1</VehicleTypeId><VehicleTypeName>Motorcycle</VehicleTypeName></VehicleTypesForMakeIds>
  </Results>
</Response>`;

export const EMPTY_RESULTS_XML = `<Response><Count>0</Count><Results/></Response>`;

export const MALFORMED_XML = `<Response><Results><AllVehicleMakes></Results>`;

export function fakeFetch(routes: Record<string, { status?: number; body: string }>): jest.MockedFunction<FetchLike> {
  return jest.fn(async (input: string) => {
    const match = Object.keys(routes).find((key) => input.includes(key));

    if (!match) {
      return new Response('not found', { status: 404 });
    }

    const route = routes[match];
    return new Response(route.body, { status: route.status ?? 200 });
  });
}
