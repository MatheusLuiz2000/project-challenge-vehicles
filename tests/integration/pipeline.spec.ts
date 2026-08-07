import { PrismaClient } from '@prisma/client';
import { AppInstance, buildApp } from '@/app';
import { loadConfig } from '@/config/env';
import { IngestionService } from '@/services/IngestionService';
import { ALL_MAKES_XML, VEHICLE_TYPES_XML, fakeFetch } from '../helpers/fixtures';

describe('ingestão -> persistência -> GraphQL', () => {
  let app: AppInstance;
  let prisma: PrismaClient<{ log: [{ emit: 'event'; level: 'query' }] }>;

  const queries: string[] = [];

  const fetchFn = fakeFetch({
    getallmakes: { body: ALL_MAKES_XML },
    'GetVehicleTypesForMakeId/440': { body: VEHICLE_TYPES_XML },
  });

  async function graphql(query: string, variables?: Record<string, unknown>) {
    const response = await app.inject({
      method: 'POST',
      url: '/graphql',
      payload: { query, variables },
    });

    return { statusCode: response.statusCode, body: response.json() };
  }

  beforeAll(async () => {
    prisma = new PrismaClient({ log: [{ emit: 'event', level: 'query' }] });
    prisma.$on('query', (event) => queries.push(event.query));

    await prisma.makeVehicleType.deleteMany();
    await prisma.vehicleType.deleteMany();
    await prisma.make.deleteMany();
    await prisma.ingestionRun.deleteMany();

    app = await buildApp({ prisma, fetchFn });
    await app.ready();

    await app.diContainer.resolve<IngestionService>('ingestionService').run();
  });

  afterAll(async () => {
    await app.close();
    await prisma.$disconnect();
  });

  it('persiste as montadoras e os vínculos com os tipos de veículo', async () => {
    expect(await prisma.make.count()).toBe(3);
    expect(await prisma.vehicleType.count()).toBe(2);
    expect(await prisma.makeVehicleType.count()).toBe(2);
  });

  it('registra a execução como parcial, listando as montadoras que falharam', async () => {
    const run = await prisma.ingestionRun.findFirst({ orderBy: { startedAt: 'desc' } });

    expect(run).toMatchObject({ status: 'partial', makesIngested: 3, typesIngested: 2 });
    expect([...(run?.failedMakeIds ?? [])].sort()).toEqual([441, 442]);
  });

  it('serve os dados combinados na forma exigida pelo desafio', async () => {
    const { statusCode, body } = await graphql(`
      {
        makes(limit: 10) {
          items {
            makeId
            makeName
            vehicleTypes {
              typeId
              typeName
            }
          }
          pageInfo {
            total
            hasNextPage
          }
        }
      }
    `);

    expect(statusCode).toBe(200);
    expect(body.data.makes.pageInfo).toEqual({ total: 3, hasNextPage: false });
    expect(body.data.makes.items[0]).toEqual({
      makeId: 440,
      makeName: 'ASTON MARTIN',
      vehicleTypes: [
        { typeId: 2, typeName: 'Passenger Car' },
        { typeId: 7, typeName: 'Multipurpose Passenger Vehicle (MPV)' },
      ],
    });
    expect(body.data.makes.items[1].vehicleTypes).toEqual([]);
  });

  it('filtra por nome e por tipo de veículo', async () => {
    const byName = await graphql(`
      {
        makes(search: "TESLA") {
          items {
            makeName
          }
          pageInfo {
            total
          }
        }
      }
    `);
    expect(byName.body.data.makes.items).toEqual([{ makeName: 'TESLA' }]);

    const byType = await graphql(`
      {
        makes(vehicleTypeId: 2) {
          items {
            makeId
          }
        }
      }
    `);
    expect(byType.body.data.makes.items).toEqual([{ makeId: 440 }]);
  });

  it('pagina por limit/offset', async () => {
    const { body } = await graphql(`
      {
        makes(limit: 2, offset: 2) {
          items {
            makeId
          }
          pageInfo {
            total
            hasNextPage
          }
        }
      }
    `);

    expect(body.data.makes.items).toHaveLength(1);
    expect(body.data.makes.pageInfo).toEqual({ total: 3, hasNextPage: false });
  });

  it('aceita variáveis tipadas na query make', async () => {
    const { body } = await graphql(
      `
        query Make($id: Int!) {
          make(makeId: $id) {
            makeName
            vehicleTypes {
              typeName
            }
          }
        }
      `,
      {
        id: 440,
      },
    );

    expect(body.data.make.makeName).toBe('ASTON MARTIN');
    expect(body.data.make.vehicleTypes).toHaveLength(2);
  });

  it('expõe tipos de veículo e estatísticas', async () => {
    const { body } = await graphql(`
      {
        vehicleTypes {
          typeId
          typeName
        }
        stats {
          totalMakes
          latestRun {
            status
          }
        }
      }
    `);

    expect(body.data.vehicleTypes).toHaveLength(2);
    expect(body.data.stats).toEqual({ totalMakes: 3, latestRun: { status: 'partial' } });
  });

  it('traduz erros de domínio em extensions.code estáveis', async () => {
    const notFound = await graphql(`
      {
        make(makeId: 99999) {
          makeName
        }
      }
    `);
    expect(notFound.body.errors[0].extensions.code).toBe('NOT_FOUND');

    const invalid = await graphql(`
      {
        makes(limit: 5000) {
          items {
            makeId
          }
        }
      }
    `);
    expect(invalid.body.errors[0].extensions.code).toBe('BAD_USER_INPUT');
  });

  it('valida a query contra o schema antes de executar', async () => {
    const { body } = await graphql(`
      {
        makes {
          campoInexistente
        }
      }
    `);
    expect(body.errors[0].message).toMatch(/Cannot query field/);
  });

  it('expõe /health com o estado do datastore', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', datastore: 'reachable', totalMakes: 3 });
  });

  it('é idempotente: reingerir não duplica registros', async () => {
    await app.diContainer.resolve<IngestionService>('ingestionService').run();

    expect(await prisma.make.count()).toBe(3);
    expect(await prisma.makeVehicleType.count()).toBe(2);
  });

  it('renomeia a montadora no upsert em vez de inserir uma segunda linha', async () => {
    await prisma.make.update({ where: { makeId: 441 }, data: { makeName: 'NOME ANTIGO' } });
    await app.diContainer.resolve<IngestionService>('ingestionService').run();

    expect(await prisma.make.findUnique({ where: { makeId: 441 } })).toMatchObject({ makeName: 'TESLA' });
    expect(await prisma.make.count()).toBe(3);
  });

  it('carrega os tipos numa única consulta para a página inteira (sem N+1)', async () => {
    queries.length = 0;

    const { body } = await graphql('{ makes(limit: 10) { items { makeId vehicleTypes { typeName } } } }');

    expect(body.data.makes.items).toHaveLength(3);
    expect(queries.filter((query) => query.includes('make_vehicle_types'))).toHaveLength(1);
  });

  it('não toca em make_vehicle_types quando os tipos não são pedidos', async () => {
    queries.length = 0;

    await graphql('{ makes(limit: 10) { items { makeId makeName } } }');

    expect(queries.filter((query) => query.includes('make_vehicle_types'))).toHaveLength(0);
  });

  it('rejeita queries mais profundas que o limite configurado', async () => {
    const shallow = await buildApp({
      prisma,
      fetchFn,
      config: { ...loadConfig(), GRAPHQL_MAX_DEPTH: 2 },
    });
    await shallow.ready();

    const response = await shallow.inject({
      method: 'POST',
      url: '/graphql',
      payload: { query: '{ makes(limit: 1) { items { vehicleTypes { typeName } } } }' },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().errors[0].message).toMatch(/depth/i);

    await shallow.close();
  });

  it('bloqueia a introspecção quando ela está desligada', async () => {
    const closed = await buildApp({
      prisma,
      fetchFn,
      config: { ...loadConfig(), GRAPHQL_INTROSPECTION_ENABLED: false },
    });
    await closed.ready();

    const response = await closed.inject({
      method: 'POST',
      url: '/graphql',
      payload: { query: '{ __schema { types { name } } }' },
    });

    expect(response.json().errors[0].message).toMatch(/introspection/i);

    await closed.close();
  });

  it('aplica rate limit no /graphql', async () => {
    const limited = await buildApp({
      prisma,
      fetchFn,
      config: { ...loadConfig(), RATE_LIMIT_MAX: 2, RATE_LIMIT_WINDOW_MS: 60_000 },
    });
    await limited.ready();

    const send = () =>
      limited.inject({ method: 'POST', url: '/graphql', payload: { query: '{ stats { totalMakes } }' } });

    expect((await send()).statusCode).toBe(200);
    expect((await send()).statusCode).toBe(200);
    const third = await send();
    expect(third.statusCode).toBe(429);
    expect(third.json().errors[0].extensions.code).toBe('TOO_MANY_REQUESTS');

    await limited.close();
  });
});
