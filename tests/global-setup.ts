import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const DEFAULT_TEST_URL = 'postgresql://vpic:vpic@localhost:5435/vpic?schema=test';

export default async function globalSetup(): Promise<void> {
  const databaseUrl = process.env.TEST_DATABASE_URL ?? DEFAULT_TEST_URL;
  const schema = new URL(databaseUrl).searchParams.get('schema');

  if (!schema || schema === 'public') {
    throw new Error(
      `TEST_DATABASE_URL precisa apontar para um schema dedicado (recebido: "${schema ?? 'nenhum'}").\n` +
        'O setup recria esse schema do zero, então apontá-lo para "public" destruiria o banco de desenvolvimento.',
    );
  }

  const cwd = resolve(__dirname, '..');
  const env = { ...process.env, DATABASE_URL: databaseUrl };

  try {
    execFileSync('npx', ['prisma', 'db', 'execute', '--stdin', '--url', databaseUrl], {
      cwd,
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      input: `DROP SCHEMA IF EXISTS "${schema}" CASCADE; CREATE SCHEMA "${schema}";`,
    });

    execFileSync('npx', ['prisma', 'migrate', 'deploy'], { cwd, env, stdio: 'pipe' });
  } catch (error) {
    throw new Error(
      `Não foi possível preparar o banco de teste (${databaseUrl}).\n` +
        'Suba o Postgres com "docker compose up -d postgres" e tente de novo.\n' +
        String((error as { stderr?: Buffer }).stderr ?? error),
    );
  }
}
