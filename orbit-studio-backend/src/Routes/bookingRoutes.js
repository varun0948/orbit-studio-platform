import { Router } from 'express';
import {
    bookingData, bookingDetail, bookingStatuses, changeBooking, createBooking, effectiveBookingStatus, scopedBooking,
} from '../bookings.js';
import pool, { transaction } from '../db.js';
import { ApiError, invalid, rateLimit } from '../http.js';
import { pageRows } from '../queries.js';
import { createOnce } from '../requests.js';
import { interval } from '../time.js';
import { choice, integer, isId, only, text } from '../validation.js';

export const bookingRoutes = Router();
export const ownerBookingRoutes = Router();
export const adminBookingRoutes = Router();

const bookerFields = "json_build_object('fullName', customer.full_name, 'email', customer.email) AS booker";

bookingRoutes.post('/', rateLimit('booking', 40, 3600, (req) => req.account.id), async (req, res) => {
    if ((req.account.accountRole ?? req.account.role) !== 'user') {
        throw new ApiError(403, 'BOOKING_ROLE_REQUIRED', 'Use a user account to book a workspace.');
    }
    const result = await createOnce(req, 'booking', (client) => createBooking(client, req.body, req.account));
    res.status(result.status).type('application/json').send(result.body);
});

function bookingList(req, scope) {
    const query = req.query;
    const management = scope !== 'personal';
    only(query, ['status', 'page', 'pageSize', ...(management ? ['workspaceId', 'startAt', 'endAt'] : [])]);
    const status = query.status === undefined ? null : choice(query.status, 'status', bookingStatuses);
    const where = [];
    const values = [];
    if (scope !== 'admin') {
        values.push(req.account.id);
        where.push(scope === 'owner' ? 'w.owner_id = $1' : 'b.customer_id = $1');
    }
    if (status) where.push(`${effectiveBookingStatus} = $${values.push(status)}`);
    if (query.workspaceId !== undefined) {
        if (!isId(query.workspaceId)) throw invalid('workspaceId', 'Choose a workspace.');
        where.push(`b.workspace_id = $${values.push(query.workspaceId)}`);
    }
    if ('startAt' in query || 'endAt' in query) {
        const { start, end } = interval(query);
        where.push(`b.start_at < $${values.push(end)}`, `b.end_at > $${values.push(start)}`);
    }
    const bookerJoin = management ? 'JOIN public.users customer ON customer.id = b.customer_id' : '';
    const from = `FROM public.bookings b JOIN public.workspaces w ON w.id = b.workspace_id
        ${bookerJoin}${where.length ? ' WHERE ' + where.join(' AND ') : ''}`;
    return pageRows(pool, query, {
        columns: `b.*, ${effectiveBookingStatus} AS effective_status${management ? ', ' + bookerFields : ''}`,
        from, values, order: 'b.created_at DESC, b.id DESC',
    }, (booking) => management
        ? { ...bookingData(booking), customerId: booking.customer_id, booker: booking.booker }
        : bookingData(booking));
}

bookingRoutes.get('/', async (req, res) => res.json(await bookingList(req, 'personal')));
ownerBookingRoutes.get('/', async (req, res) => res.json(await bookingList(req, 'owner')));
adminBookingRoutes.get('/', async (req, res) => res.json(await bookingList(req, 'admin')));

function bookingDetails(scope) {
    return async (req, res) => {
        const data = await transaction(async (client) => {
            await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
            const booking = await scopedBooking(client, req.params.id, req.account, scope);
            const detail = await bookingDetail(client, booking, req.account);
            if (scope === 'owner' || scope === 'admin') {
                const { rows: [{ booker }] } = await client.query(
                    `SELECT ${bookerFields} FROM public.users customer WHERE customer.id = $1`,
                    [booking.customer_id],
                );
                detail.booker = booker;
            }
            return detail;
        });
        res.json({ data });
    };
}

function cancelBooking(scope) {
    return async (req, res) => {
        only(req.body, ['reason']);
        const reason = text(req.body.reason, 'reason', 1000, { optional: scope !== 'admin' });
        const data = await changeBooking(req.params.id, req.account, scope, 'cancelled', reason);
        res.json({ data });
    };
}

bookingRoutes.get('/:id', bookingDetails('personal'));
ownerBookingRoutes.get('/:id', bookingDetails('owner'));
adminBookingRoutes.get('/:id', bookingDetails('admin'));
bookingRoutes.patch('/:id/cancel', cancelBooking('personal'));
ownerBookingRoutes.patch('/:id/cancel', cancelBooking('owner'));
adminBookingRoutes.patch('/:id/cancel', cancelBooking('admin'));

ownerBookingRoutes.patch('/:id/decision', async (req, res) => {
    only(req.body, ['decision', 'reason']);
    const approve = choice(req.body.decision, 'decision', ['approve', 'reject']) === 'approve';
    const reason = text(req.body.reason, 'reason', 1000, { optional: approve });
    const data = await changeBooking(req.params.id, req.account, 'owner', approve ? 'confirmed' : 'rejected', reason);
    res.json({ data });
});

ownerBookingRoutes.patch('/:id/complete', async (req, res) => {
    only(req.body, []);
    const data = await changeBooking(req.params.id, req.account, 'owner', 'completed', null);
    res.json({ data });
});

bookingRoutes.post('/:id/feedback', async (req, res) => {
    only(req.body, ['satisfactionRating', 'matchRating']);
    const satisfaction = integer(req.body.satisfactionRating, 'satisfactionRating', 1, 5);
    const match = req.body.matchRating === undefined ? null : integer(req.body.matchRating, 'matchRating', 1, 5);
    const data = await transaction(async (client) => {
        const booking = await scopedBooking(client, req.params.id, req.account, 'requester', { lock: true });
        if (booking.status !== 'completed') throw new ApiError(409, 'INVALID_TRANSITION', 'Only completed bookings can be rated.');
        if (match !== null && !booking.search_id) throw invalid('matchRating', 'A search match is required for this rating.');
        const { rows: [feedback] } = await client.query(`
            INSERT INTO public.booking_feedback (booking_id, requester_id, satisfaction_rating, match_rating)
            VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING *
        `, [booking.id, req.account.id, satisfaction, match]);
        if (!feedback) throw new ApiError(409, 'FEEDBACK_EXISTS', 'Feedback for this booking has already been submitted.');
        return {
            bookingId: feedback.booking_id, satisfactionRating: feedback.satisfaction_rating,
            matchRating: feedback.match_rating, createdAt: feedback.created_at,
        };
    });
    res.status(201).json({ data });
});
