import { memberRole } from './sessions.js';
import { pagination } from './validation.js';

export async function pageRows(client, query, { columns, from, order, values = [] }, serialize) {
    const { page, pageSize, offset } = pagination(query);
    const [{ rows }, { rows: [count] }] = await Promise.all([
        client.query(`
            SELECT ${columns} ${from} ORDER BY ${order}
            LIMIT $${values.length + 1} OFFSET $${values.length + 2}
        `, [...values, pageSize, offset]),
        client.query(`SELECT count(*) AS total ${from}`, values),
    ]);
    return { data: rows.map(serialize), page, pageSize, total: Number(count.total) };
}

export async function audit(client, { actor, resource, id, event, metadata = {} }) {
    const { rows: [record] } = await client.query(`
        INSERT INTO public.audit_events (actor_id, actor_role, resource_type, resource_id, event_type, metadata)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id
    `, [actor?.id ?? null, actor ? memberRole(actor.role) : null, resource, String(id), event, metadata]);
    return record.id;
}
