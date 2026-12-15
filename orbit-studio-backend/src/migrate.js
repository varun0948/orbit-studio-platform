import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pool, { transaction } from './db.js';

const directory = new URL('../migrations/', import.meta.url);

export async function migrate(database = pool) {
    const files = (await readdir(directory)).filter((file) => /^\d+_.*\.sql$/.test(file)).sort();
    return transaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(201010817)');
        await client.query(`
            CREATE TABLE IF NOT EXISTS public.schema_migrations (
                version text PRIMARY KEY,
                applied_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
            )`);
        const { rows } = await client.query('SELECT version FROM public.schema_migrations');
        const applied = new Set(rows.map(({ version }) => version));
        const installed = [];
        for (const file of files) {
            if (applied.has(file)) continue;
            await client.query(await readFile(new URL(file, directory), 'utf8'));
            await client.query('INSERT INTO public.schema_migrations (version) VALUES ($1)', [file]);
            installed.push(file);
        }
        return installed;
    }, database);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        const installed = await migrate();
        console.log(installed.length ? `Applied ${installed.join(', ')}` : 'Migrations are up to date.');
    } catch (error) {
        console.error('Migration failed', error.code ?? error.name, error.message);
        process.exitCode = 1;
    } finally {
        await pool.end();
    }
}
