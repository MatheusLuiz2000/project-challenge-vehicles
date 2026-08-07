import { FetchLike, VpicClient } from '@/infra/vpic/vpic-client';
import { TransformationError, UpstreamRequestError, XmlParseError } from '@/domain/errors';
import { loadConfig } from '@/config/env';
import { logger } from '@/infra/logger';
import { ALL_MAKES_XML, MALFORMED_XML, VEHICLE_TYPES_XML, fakeFetch } from '../helpers/fixtures';

const config = loadConfig();

function buildClient(fetchFn: FetchLike) {
  return new VpicClient(config, logger, fetchFn);
}

describe('VpicClient', () => {
  it('busca e transforma todas as montadoras', async () => {
    const fetchFn = fakeFetch({ getallmakes: { body: ALL_MAKES_XML } });
    const makes = await buildClient(fetchFn).getAllMakes();

    expect(makes).toHaveLength(3);
    expect(makes[0]).toEqual({ makeId: 440, makeName: 'ASTON MARTIN' });
    expect(fetchFn).toHaveBeenCalledWith(
      `${config.VPIC_BASE_URL}/getallmakes?format=XML`,
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('busca e transforma os tipos de veículo de uma montadora', async () => {
    const fetchFn = fakeFetch({ GetVehicleTypesForMakeId: { body: VEHICLE_TYPES_XML } });
    const types = await buildClient(fetchFn).getVehicleTypesForMake(440);

    expect(types).toEqual([
      { typeId: 2, typeName: 'Passenger Car' },
      { typeId: 7, typeName: 'Multipurpose Passenger Vehicle (MPV)' },
    ]);
    expect(fetchFn.mock.calls[0][0]).toContain('/GetVehicleTypesForMakeId/440?format=xml');
  });

  it('repete falhas transitórias e devolve o resultado da tentativa bem-sucedida', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(new Response('erro', { status: 503 }))
      .mockResolvedValueOnce(new Response(ALL_MAKES_XML, { status: 200 }));

    const makes = await buildClient(fetchFn).getAllMakes();

    expect(makes).toHaveLength(3);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('não repete erros definitivos (4xx)', async () => {
    const fetchFn = jest.fn().mockResolvedValue(new Response('não encontrado', { status: 404 }));

    await expect(buildClient(fetchFn).getAllMakes()).rejects.toThrow(UpstreamRequestError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('desiste após esgotar as tentativas', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new Error('ECONNRESET'));

    await expect(buildClient(fetchFn).getAllMakes()).rejects.toMatchObject({ code: 'UPSTREAM_REQUEST_ERROR' });
    expect(fetchFn).toHaveBeenCalledTimes(config.VPIC_MAX_RETRIES + 1);
  });

  it('converte timeout (AbortError) em UpstreamRequestError', async () => {
    const abortError = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const fetchFn = jest.fn().mockRejectedValue(abortError);

    await expect(buildClient(fetchFn).getAllMakes()).rejects.toMatchObject({
      code: 'UPSTREAM_REQUEST_ERROR',
      context: expect.objectContaining({ aborted: true }),
    });
  });

  it('propaga XmlParseError quando o upstream devolve XML malformado', async () => {
    const fetchFn = fakeFetch({ getallmakes: { body: MALFORMED_XML } });
    await expect(buildClient(fetchFn).getAllMakes()).rejects.toThrow(XmlParseError);
  });

  it('propaga TransformationError quando o XML é válido mas fora do contrato', async () => {
    const fetchFn = fakeFetch({ getallmakes: { body: '<Outro><Coisa/></Outro>' } });
    await expect(buildClient(fetchFn).getAllMakes()).rejects.toThrow(TransformationError);
  });
});
