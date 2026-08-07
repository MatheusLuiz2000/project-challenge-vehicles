import { XMLParser, XMLValidator } from 'fast-xml-parser';
import { XmlParseError } from '@/domain/errors';

const parser = new XMLParser({
  ignoreAttributes: true,
  parseTagValue: false,
  trimValues: true,
});

export function parseXml(xml: string, source: string): unknown {
  if (typeof xml !== 'string' || xml.trim() === '') {
    throw new XmlParseError('Empty XML payload', { source });
  }

  const validation = XMLValidator.validate(xml);

  if (validation !== true) {
    throw new XmlParseError('XML bad formated', { source, detail: validation.err?.msg }, validation.err);
  }

  try {
    return parser.parse(xml);
  } catch (error) {
    throw new XmlParseError('Failed to convert XML to JSON', { source }, error);
  }
}
