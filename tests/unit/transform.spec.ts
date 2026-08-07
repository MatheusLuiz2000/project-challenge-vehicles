import { combine, ensureArray, toMakes, toVehicleTypes } from '@/domain/transform';
import { TransformationError } from '@/domain/errors';
import { parseXml } from '@/infra/vpic/xml';
import { ALL_MAKES_XML, EMPTY_RESULTS_XML, SINGLE_VEHICLE_TYPE_XML, VEHICLE_TYPES_XML } from '../helpers/fixtures';

describe('ensureArray', () => {
  it('normaliza valor único, array e ausência de valor', () => {
    expect(ensureArray('a')).toEqual(['a']);
    expect(ensureArray(['a', 'b'])).toEqual(['a', 'b']);
    expect(ensureArray(undefined)).toEqual([]);
    expect(ensureArray(null)).toEqual([]);
  });
});

describe('toMakes', () => {
  it('converte o XML de /getallmakes em Make[] com IDs numéricos', () => {
    expect(toMakes(parseXml(ALL_MAKES_XML, 'test'))).toEqual([
      { makeId: 440, makeName: 'ASTON MARTIN' },
      { makeId: 441, makeName: 'TESLA' },
      { makeId: 442, makeName: 'HARLEY-DAVIDSON' },
    ]);
  });

  it('normaliza um único <AllVehicleMakes> para array', () => {
    const xml = `<Response><Results><AllVehicleMakes><Make_ID>7</Make_ID><Make_Name>SOLO</Make_Name></AllVehicleMakes></Results></Response>`;
    expect(toMakes(parseXml(xml, 'test'))).toEqual([{ makeId: 7, makeName: 'SOLO' }]);
  });

  it('remove duplicatas mantendo a última ocorrência', () => {
    const xml = `<Response><Results>
      <AllVehicleMakes><Make_ID>1</Make_ID><Make_Name>A</Make_Name></AllVehicleMakes>
      <AllVehicleMakes><Make_ID>1</Make_ID><Make_Name>A CORRIGIDO</Make_Name></AllVehicleMakes>
    </Results></Response>`;
    expect(toMakes(parseXml(xml, 'test'))).toEqual([{ makeId: 1, makeName: 'A CORRIGIDO' }]);
  });

  it('trata <Results/> vazio como lista vazia', () => {
    expect(toMakes(parseXml(EMPTY_RESULTS_XML, 'test'))).toEqual([]);
  });

  it('rejeita payload sem <Response>', () => {
    expect(() => toMakes({ Outro: {} })).toThrow(TransformationError);
    expect(() => toMakes(null)).toThrow(TransformationError);
  });

  it('rejeita <Results> que não é objeto', () => {
    expect(() => toMakes({ Response: { Results: 'texto' } })).toThrow(TransformationError);
  });

  it('rejeita item que não é objeto', () => {
    expect(() => toMakes({ Response: { Results: { AllVehicleMakes: ['texto'] } } })).toThrow(TransformationError);
  });

  it('rejeita Make_ID não numérico ou não positivo', () => {
    const invalid = `<Response><Results><AllVehicleMakes><Make_ID>abc</Make_ID><Make_Name>X</Make_Name></AllVehicleMakes></Results></Response>`;
    expect(() => toMakes(parseXml(invalid, 'test'))).toThrow(/Make_ID/);

    const zero = `<Response><Results><AllVehicleMakes><Make_ID>0</Make_ID><Make_Name>X</Make_Name></AllVehicleMakes></Results></Response>`;
    expect(() => toMakes(parseXml(zero, 'test'))).toThrow(TransformationError);
  });

  it('rejeita item sem os campos esperados', () => {
    expect(() => toMakes({ Response: { Results: { AllVehicleMakes: {} } } })).toThrow(/Make_ID/);
    expect(() => toMakes({ Response: { Results: { AllVehicleMakes: { Make_ID: 3 } } } })).toThrow(/Make_Name/);
  });

  it('rejeita Make_Name vazio', () => {
    expect(() => toMakes({ Response: { Results: { AllVehicleMakes: { Make_ID: 5, Make_Name: '  ' } } } })).toThrow(
      /Make_Name/,
    );
  });
});

describe('toVehicleTypes', () => {
  it('converte o XML de /GetVehicleTypesForMakeId em VehicleType[]', () => {
    expect(toVehicleTypes(parseXml(VEHICLE_TYPES_XML, 'test'))).toEqual([
      { typeId: 2, typeName: 'Passenger Car' },
      { typeId: 7, typeName: 'Multipurpose Passenger Vehicle (MPV)' },
    ]);
  });

  it('normaliza resultado único e deduplica por typeId', () => {
    expect(toVehicleTypes(parseXml(SINGLE_VEHICLE_TYPE_XML, 'test'))).toEqual([{ typeId: 1, typeName: 'Motorcycle' }]);

    const duplicated = {
      Response: {
        Results: {
          VehicleTypesForMakeIds: [
            { VehicleTypeId: '2', VehicleTypeName: 'Passenger Car' },
            { VehicleTypeId: '2', VehicleTypeName: 'Passenger Car' },
          ],
        },
      },
    };
    expect(toVehicleTypes(duplicated)).toHaveLength(1);
  });

  it('trata make sem tipos como lista vazia', () => {
    expect(toVehicleTypes(parseXml(EMPTY_RESULTS_XML, 'test'))).toEqual([]);
  });

  it('rejeita itens fora do contrato', () => {
    expect(() => toVehicleTypes({ Response: { Results: { VehicleTypesForMakeIds: [42] } } })).toThrow(
      TransformationError,
    );
    expect(() =>
      toVehicleTypes({
        Response: { Results: { VehicleTypesForMakeIds: { VehicleTypeId: 'x', VehicleTypeName: 'y' } } },
      }),
    ).toThrow(/VehicleTypeId/);
    expect(() =>
      toVehicleTypes({ Response: { Results: { VehicleTypesForMakeIds: { VehicleTypeId: 3, VehicleTypeName: '' } } } }),
    ).toThrow(/VehicleTypeName/);
  });
});

describe('combine', () => {
  it('produz exatamente a forma final exigida pelo desafio', () => {
    const makes = toMakes(parseXml(ALL_MAKES_XML, 'test'));
    const typesByMakeId = new Map([[440, toVehicleTypes(parseXml(VEHICLE_TYPES_XML, 'test'))]]);

    expect(combine(makes, typesByMakeId)).toEqual([
      {
        makeId: 440,
        makeName: 'ASTON MARTIN',
        vehicleTypes: [
          { typeId: 2, typeName: 'Passenger Car' },
          { typeId: 7, typeName: 'Multipurpose Passenger Vehicle (MPV)' },
        ],
      },

      { makeId: 441, makeName: 'TESLA', vehicleTypes: [] },
      { makeId: 442, makeName: 'HARLEY-DAVIDSON', vehicleTypes: [] },
    ]);
  });

  it('não altera a lista de entrada', () => {
    const makes = [{ makeId: 1, makeName: 'A' }];
    combine(makes, new Map());
    expect(makes).toEqual([{ makeId: 1, makeName: 'A' }]);
  });
});
