// Starts a real PostgreSQL database for the integration tests.
// - If TEST_DATABASE_URL is set (GitHub Actions), it creates a temporary database there.
// - Otherwise it starts a throw-away PostgreSQL container with Testcontainers (Docker Desktop must run).
const { Pool } = require('pg');
const { initDb } = require('../../../src/db/init');

async function startDatabase() {
  if (process.env.TEST_DATABASE_URL) {
    const admin = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    const name = `buvette_test_${process.pid}_${Date.now()}`;
    await admin.query(`CREATE DATABASE ${name}`);
    const url = new URL(process.env.TEST_DATABASE_URL);
    url.pathname = `/${name}`;
    const pool = new Pool({ connectionString: url.toString() });
    return {
      pool,
      async stop() {
        await pool.end();
        await admin.query(`DROP DATABASE IF EXISTS ${name}`);
        await admin.end();
      },
    };
  }

  const { PostgreSqlContainer } = require('@testcontainers/postgresql');
  const container = await new PostgreSqlContainer('postgres:16-alpine').start();
  const pool = new Pool({ connectionString: container.getConnectionUri() });
  return {
    pool,
    async stop() {
      await pool.end();
      await container.stop();
    },
  };
}

// Puts the database back to the starting state (4 dishes, no card, no order).
async function resetDatabase(pool) {
  await initDb(pool);
}

module.exports = { startDatabase, resetDatabase };