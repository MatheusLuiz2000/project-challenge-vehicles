import { UpstreamRequestError } from '@/domain/errors';
import { toMakes, toVehicleTypes } from '@/domain/transform';
import { Make, VehicleType } from '@/domain/vehicle';
import { parseXml } from '@/infra/vpic/xml';
import { AppConfig } from '@/config/env';
import { Logger } from '@/infra/logger';

export interface VpicClientInterface {
  getAllMakes(): Promise<Make[]>;
  getVehicleTypesForMake(makeId: number): Promise<VehicleType[]>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export class VpicClient implements VpicClientInterface {
  constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
    private readonly fetchFn: FetchLike = globalThis.fetch,
  ) {}

  async getAllMakes(): Promise<Make[]> {
    const xml = await this.request('/getallmakes?format=XML', 'getallmakes');
    return toMakes(parseXml(xml, 'getallmakes'));
  }

  async getVehicleTypesForMake(makeId: number): Promise<VehicleType[]> {
    const source = `GetVehicleTypesForMakeId/${makeId}`;
    const xml = await this.request(`/GetVehicleTypesForMakeId/${makeId}?format=xml`, source);
    return toVehicleTypes(parseXml(xml, source));
  }

  private async request(path: string, source: string): Promise<string> {
    const url = `${this.config.VPIC_BASE_URL}${path}`;
    const maxAttempts = this.config.VPIC_MAX_RETRIES + 1;

    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.attempt(url, source, attempt);
      } catch (error) {
        lastError = error;

        const retryable = error instanceof UpstreamRequestError && error.context.retryable === true;

        if (!retryable || attempt === maxAttempts) break;

        const delay = this.config.VPIC_RETRY_BASE_DELAY_MS * 2 ** (attempt - 1);

        this.logger.warn(
          { source, url, attempt, maxAttempts, delay, err: error },
          'Transient failure when consulting the vPIC; new attempt scheduled',
        );

        await sleep(delay);
      }
    }

    this.logger.error({ source, url, err: lastError }, 'Request to vPIC failed definitively');
    throw lastError;
  }

  private async attempt(url: string, source: string, attempt: number): Promise<string> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.VPIC_TIMEOUT_MS);

    try {
      const response = await this.fetchFn(url, {
        method: 'GET',
        headers: { accept: 'application/xml' },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new UpstreamRequestError(`vPIC responded with ${response.status}`, {
          source,
          url,
          status: response.status,
          attempt,
          retryable: RETRYABLE_STATUS.has(response.status),
        });
      }

      const body = await response.text();

      this.logger.debug({ source, url, attempt, bytes: body.length }, 'Response from vPIC received');

      return body;
    } catch (error) {
      if (error instanceof UpstreamRequestError) throw error;

      const aborted = (error as Error)?.name === 'AbortError';

      throw new UpstreamRequestError(
        aborted
          ? `Timeout of ${this.config.VPIC_TIMEOUT_MS}ms when consulting the vPIC`
          : 'Network failure when consulting the vPIC',
        { source, url, attempt, retryable: true, aborted },
        error,
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
