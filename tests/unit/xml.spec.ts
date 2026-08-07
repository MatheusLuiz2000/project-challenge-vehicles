import { parseXml } from '@/infra/vpic/xml';
import { XmlParseError } from '@/domain/errors';
import { MALFORMED_XML, VEHICLE_TYPES_XML } from '../helpers/fixtures';

type ParsedResponse = {
  Response: {
    Count?: string;
    Results?: { VehicleTypesForMakeIds?: unknown[] };
  };
};

describe('parseXml', () => {
  it('converte XML válido em objeto JSON', () => {
    const parsed = parseXml(VEHICLE_TYPES_XML, 'test') as ParsedResponse;
    expect(parsed.Response.Count).toBe('2');
    expect(parsed.Response.Results?.VehicleTypesForMakeIds).toHaveLength(2);
  });

  it('mantém os valores como string (coerção fica na transformação)', () => {
    const parsed = parseXml('<Response><Count>42</Count></Response>', 'test') as ParsedResponse;
    expect(parsed.Response.Count).toBe('42');
  });

  it('lança XmlParseError para XML malformado', () => {
    expect(() => parseXml(MALFORMED_XML, 'getallmakes')).toThrow(XmlParseError);
  });

  it('lança XmlParseError para payload vazio ou não-string', () => {
    expect(() => parseXml('', 'test')).toThrow(XmlParseError);
    expect(() => parseXml('   ', 'test')).toThrow(XmlParseError);
    expect(() => parseXml(undefined as unknown as string, 'test')).toThrow(XmlParseError);
  });

  it('inclui a origem no contexto do erro', () => {
    try {
      parseXml('', 'getallmakes');
      fail('deveria ter lançado');
    } catch (error) {
      expect((error as XmlParseError).context).toMatchObject({ source: 'getallmakes' });
      expect((error as XmlParseError).code).toBe('XML_PARSE_ERROR');
    }
  });
});
