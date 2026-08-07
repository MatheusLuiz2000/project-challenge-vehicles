process.env.NODE_ENV = 'test';

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://vpic:vpic@localhost:5435/vpic?schema=test';
process.env.LOG_LEVEL = 'silent';
process.env.LOG_PRETTY = 'false';
process.env.VPIC_BASE_URL = 'https://vpic.test/api/vehicles';
process.env.VPIC_RETRY_BASE_DELAY_MS = '0';
process.env.INGEST_MAKE_LIMIT = '0';
process.env.INGEST_ON_STARTUP = 'false';
process.env.GRAPHIQL_ENABLED = 'false';
