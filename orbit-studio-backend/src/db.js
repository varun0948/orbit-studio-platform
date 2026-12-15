import pg from 'pg';

const { Pool } = pg;

const pool = new Pool({
    connectionString: process.env.DATABASE_URL || undefined,
    connectionTimeoutMillis: 5000,
    max: Number(process.env.PGPOOL_MAX || 5),
});

pool.on('error', (error) => {
    console.error('PostgreSQL pool error:', error.code);
});

export default pool;

export async function transaction(work, database = pool) {
    const client = await database.connect();
    let releaseError;
    try {
        await client.query('BEGIN');
        const result = await work(client);
        await client.query('COMMIT');
        return result;
    } catch (error) {
        try {
            await client.query('ROLLBACK');
        } catch (rollbackError) {
            releaseError = rollbackError;
        }
        throw error;
    } finally {
        client.release(releaseError);
    }
}
