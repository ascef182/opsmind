/**
 * Prepares a hosted Postgres (Neon, Supabase, RDS) for OpsMind without the
 * docker init scripts: enables pgvector and creates the restricted app role
 * that the API connects with, so Row-Level Security applies to it.
 *
 * The role name and password come from DATABASE_URL_APP, so the only secret is
 * the one you already set. Runs as the owner (DATABASE_URL) and is idempotent:
 * run it before `prisma migrate deploy` and again after it to grant access to
 * the tables the migrations created.
 */
import { PrismaClient } from '@prisma/client';

function quoteIdent(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

function quoteLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

async function main(): Promise<void> {
  const appUrl = process.env.DATABASE_URL_APP;
  if (!appUrl) throw new Error('DATABASE_URL_APP is required');
  const parsed = new URL(appUrl);
  const role = decodeURIComponent(parsed.username);
  const password = decodeURIComponent(parsed.password);
  if (!role || !password) throw new Error('DATABASE_URL_APP must include a user and a password');

  const prisma = new PrismaClient();
  try {
    const [{ owner, database }] = await prisma.$queryRaw<{ owner: string; database: string }[]>`
      SELECT current_user AS owner, current_database() AS database`;
    if (owner === role) throw new Error('DATABASE_URL_APP must use a different user than DATABASE_URL');

    const r = quoteIdent(role);
    await prisma.$executeRawUnsafe('CREATE EXTENSION IF NOT EXISTS vector');
    const exists = await prisma.$queryRaw<unknown[]>`SELECT 1 FROM pg_roles WHERE rolname = ${role}`;
    // NOBYPASSRLS is the point of this role: every query it runs goes through the policies.
    const attributes = `LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD ${quoteLiteral(password)}`;
    await prisma.$executeRawUnsafe(
      exists.length > 0 ? `ALTER ROLE ${r} WITH ${attributes}` : `CREATE ROLE ${r} WITH ${attributes}`,
    );
    await prisma.$executeRawUnsafe(`GRANT CONNECT ON DATABASE ${quoteIdent(database)} TO ${r}`);
    await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${r}`);
    await prisma.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${r}`);
    await prisma.$executeRawUnsafe(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${r}`);
    await prisma.$executeRawUnsafe(
      `ALTER DEFAULT PRIVILEGES FOR ROLE ${quoteIdent(owner)} IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${r}`,
    );
    console.log(`Database ready: pgvector enabled, role ${role} granted on ${database}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
