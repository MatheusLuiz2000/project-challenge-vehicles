import { loadConfig, resetConfig } from '@/config/env';

describe('loadConfig', () => {
  beforeEach(() => resetConfig());
  afterAll(() => resetConfig());

  it('aplica defaults razoáveis quando o ambiente está vazio', () => {
    const config = loadConfig({} as NodeJS.ProcessEnv);

    expect(config).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3005,
      LOG_LEVEL: 'info',
      VPIC_BASE_URL: 'https://vpic.nhtsa.dot.gov/api/vehicles',
      INGEST_CONCURRENCY: 10,
      GRAPHIQL_ENABLED: false,
      GRAPHQL_MAX_DEPTH: 8,
      RATE_LIMIT_MAX: 120,
      isProduction: false,
    });
  });

  it('exige opt-in explícito para o GraphiQL', () => {
    expect(loadConfig({ GRAPHIQL_ENABLED: 'true' } as NodeJS.ProcessEnv).GRAPHIQL_ENABLED).toBe(true);
  });

  it('desliga a introspecção em produção, mas permite sobrescrever', () => {
    expect(loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv).GRAPHQL_INTROSPECTION_ENABLED).toBe(false);

    resetConfig();
    expect(loadConfig({ NODE_ENV: 'development' } as NodeJS.ProcessEnv).GRAPHQL_INTROSPECTION_ENABLED).toBe(true);

    resetConfig();
    const forced = loadConfig({
      NODE_ENV: 'production',
      GRAPHQL_INTROSPECTION_ENABLED: 'true',
    } as NodeJS.ProcessEnv);
    expect(forced.GRAPHQL_INTROSPECTION_ENABLED).toBe(true);
  });

  it('coage números e booleanos vindos do ambiente', () => {
    const config = loadConfig({ PORT: '8080', INGEST_ON_STARTUP: 'true', LOG_PRETTY: '1' } as NodeJS.ProcessEnv);

    expect(config.PORT).toBe(8080);
    expect(config.INGEST_ON_STARTUP).toBe(true);
    expect(config.LOG_PRETTY).toBe(true);
  });

  it('marca os flags de ambiente', () => {
    expect(loadConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv).isProduction).toBe(true);
    resetConfig();
    expect(loadConfig({ NODE_ENV: 'test' } as NodeJS.ProcessEnv).isTest).toBe(true);
  });

  it('falha na inicialização com configuração inválida', () => {
    expect(() => loadConfig({ PORT: 'not-a-number' } as NodeJS.ProcessEnv)).toThrow(/Invalid configuration/);
    resetConfig();
    expect(() => loadConfig({ VPIC_BASE_URL: 'nao-e-url' } as NodeJS.ProcessEnv)).toThrow(/VPIC_BASE_URL/);
    resetConfig();
    expect(() => loadConfig({ NODE_ENV: 'staging' } as NodeJS.ProcessEnv)).toThrow(/NODE_ENV/);
  });

  it('memoiza o resultado entre chamadas', () => {
    expect(loadConfig({ PORT: '4000' } as NodeJS.ProcessEnv)).toBe(loadConfig({ PORT: '9999' } as NodeJS.ProcessEnv));
  });
});

describe('mapWithConcurrency', () => {
  it('preserva a ordem e respeita o limite de paralelismo', async () => {
    const { mapWithConcurrency, chunk } = await import('@/domain/concurrency');

    let active = 0;
    let peak = 0;

    const result = await mapWithConcurrency([1, 2, 3, 4, 5, 6], 2, async (item) => {
      active += 1;
      peak = Math.max(peak, active);
      await new Promise((resolve) => setTimeout(resolve, 1));
      active -= 1;
      return item * 2;
    });

    expect(result).toEqual([2, 4, 6, 8, 10, 12]);
    expect(peak).toBeLessThanOrEqual(2);
    expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
    expect(chunk([], 2)).toEqual([]);
  });

  it('valida os parâmetros', async () => {
    const { mapWithConcurrency, chunk } = await import('@/domain/concurrency');

    await expect(mapWithConcurrency([1], 0, async (item) => item)).rejects.toThrow(RangeError);
    expect(() => chunk([1], 0)).toThrow(RangeError);
  });
});
