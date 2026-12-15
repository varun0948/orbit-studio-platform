import { Router } from 'express';
import { scopedBooking } from '../bookings.js';
import pool, { transaction } from '../db.js';
import { ApiError, invalid, notFound, rateLimit } from '../http.js';
import { pageRows } from '../queries.js';
import { createOnce, notifyEvent } from '../requests.js';
import { choice, isId, only, text } from '../validation.js';

const ticketStatuses = ['open', 'closed'];
const columns = 't.*, u.full_name AS requester_name, u.email AS requester_email, b.workspace_name';
const from = `FROM public.support_tickets t
    JOIN public.users u ON u.id = t.requester_id
    LEFT JOIN public.bookings b ON b.id = t.booking_id`;

function ticketData(ticket) {
    return {
        id: ticket.id, subject: ticket.subject, status: ticket.status,
        bookingId: ticket.booking_id, workspaceName: ticket.workspace_name,
        createdAt: ticket.created_at, updatedAt: ticket.updated_at,
        requesterName: ticket.requester_name, requesterEmail: ticket.requester_email,
    };
}

function ticketNotFound() {
    return notFound('Support ticket not found.');
}

async function readTicket(client, id, requesterId, { lock = false } = {}) {
    if (!isId(id)) throw ticketNotFound();
    const { rows: [ticket] } = await client.query(`
        SELECT ${columns} ${from} WHERE t.id = $1 AND ($2::bigint IS NULL OR t.requester_id = $2)
        ${lock ? 'FOR UPDATE OF t' : ''}
    `, [id, requesterId]);
    if (!ticket) throw ticketNotFound();
    return ticket;
}

async function ticketDetail(client, ticket) {
    const { rows: messages } = await client.query(`
        SELECT id, role, message, created_at AS "createdAt"
        FROM public.support_messages WHERE ticket_id = $1 ORDER BY created_at, id
    `, [ticket.id]);
    return { ...ticketData(ticket), messages };
}

async function appendMessage(client, ticket, actor, role, message, event) {
    if (ticket.status === 'closed') throw new ApiError(409, 'TICKET_CLOSED', 'This support ticket is closed.');
    await client.query(`
        INSERT INTO public.support_messages (ticket_id, author_id, role, message)
        VALUES ($1, $2, $3, $4)
    `, [ticket.id, actor.id, role, message]);
    const { rows: [{ updated_at }] } = await client.query(`
        UPDATE public.support_tickets SET updated_at = clock_timestamp() WHERE id = $1 RETURNING updated_at
    `, [ticket.id]);
    await notifyEvent(client, { actor, resource: 'support_ticket', id: ticket.id, event }, role === 'admin'
        ? { recipients: [ticket.requester_id] }
        : { administrators: true });
    return ticketDetail(client, { ...ticket, updated_at });
}

function supportRoutesFor(role) {
    const routes = Router();
    const requesterId = (req) => role === 'member' ? req.account.id : null;

    routes.get('/', async (req, res) => {
        only(req.query, ['page', 'pageSize', 'status']);
        const status = req.query.status === undefined ? null : choice(req.query.status, 'status', ticketStatuses);
        res.json(await pageRows(pool, req.query, {
            columns,
            from: `${from} WHERE ($1::bigint IS NULL OR t.requester_id = $1) AND ($2::text IS NULL OR t.status = $2)`,
            values: [requesterId(req), status], order: 't.updated_at DESC, t.id DESC',
        }, ticketData));
    });

    routes.get('/:id', async (req, res) => {
        const data = await transaction(async (client) => {
            await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
            const ticket = await readTicket(client, req.params.id, requesterId(req));
            return ticketDetail(client, ticket);
        });
        res.json({ data });
    });

    routes.post('/:id/messages', rateLimit('support-message', 60, 3600, (req) => req.account.id), async (req, res) => {
        only(req.body, ['message']);
        const message = text(req.body.message, 'message', 3000);
        const { id } = req.params;
        if (!isId(id)) throw ticketNotFound();
        const result = await createOnce(req, 'support-message', async (client) => {
            const ticket = await readTicket(client, id, requesterId(req), { lock: true });
            return appendMessage(client, ticket, req.account, role, message, `support_ticket.${role}_reply`);
        }, { scope: String(BigInt(id)) });
        res.status(result.status).type('application/json').send(result.body);
    });

    return routes;
}

export const memberSupportRoutes = supportRoutesFor('member');
export const adminSupportRoutes = supportRoutesFor('admin');

memberSupportRoutes.post('/', rateLimit('support-ticket', 15, 3600, (req) => req.account.id), async (req, res) => {
    only(req.body, ['subject', 'message', 'bookingId']);
    const subject = text(req.body.subject, 'subject', 120);
    const message = text(req.body.message, 'message', 3000);
    const suppliedBooking = req.body.bookingId ?? null;
    if (suppliedBooking !== null && !isId(suppliedBooking)) throw invalid('bookingId', 'Choose a booking.');
    const result = await createOnce(req, 'support-ticket', async (client) => {
        const booking = suppliedBooking === null ? null : await scopedBooking(client, suppliedBooking, req.account, 'requester');
        const { rows: [{ id }] } = await client.query(`
            INSERT INTO public.support_tickets (requester_id, booking_id, subject)
            VALUES ($1, $2, $3) RETURNING id
        `, [req.account.id, booking?.id ?? null, subject]);
        const ticket = await readTicket(client, id, req.account.id);
        return appendMessage(client, ticket, req.account, 'member', message, 'support_ticket.opened');
    });
    res.status(result.status).type('application/json').send(result.body);
});

adminSupportRoutes.patch('/:id', async (req, res) => {
    only(req.body, ['status']);
    const status = choice(req.body.status, 'status', ticketStatuses);
    const data = await transaction(async (client) => {
        const ticket = await readTicket(client, req.params.id, null, { lock: true });
        if (ticket.status === status) return ticketDetail(client, ticket);
        const { rows: [{ updated_at }] } = await client.query(`
            UPDATE public.support_tickets SET status = $2, updated_at = clock_timestamp()
            WHERE id = $1 RETURNING updated_at
        `, [ticket.id, status]);
        return ticketDetail(client, { ...ticket, status, updated_at });
    });
    res.json({ data });
});
