import { Router } from 'express';
import pool from '../db.js';
import { invalid } from '../http.js';
import { pageRows } from '../queries.js';
import { dayMs, instant } from '../time.js';
import { only } from '../validation.js';

export const reportRoutes = Router();

reportRoutes.get('/activity', async (req, res) => {
    only(req.query, ['page', 'pageSize']);
    res.json(await pageRows(pool, req.query, {
        columns: 'id, actor_role, resource_type, resource_id, event_type, created_at, metadata',
        from: 'FROM public.audit_events',
        order: 'created_at DESC, id DESC',
    }, (row) => ({
        id: row.id, actorRole: row.actor_role, resourceType: row.resource_type,
        resourceId: row.resource_id, eventType: row.event_type, at: row.created_at, metadata: row.metadata,
    })));
});

reportRoutes.get('/metrics', async (req, res) => {
    only(req.query, ['from', 'endAt']);
    const from = instant(req.query.from, 'from');
    const end = instant(req.query.endAt, 'endAt');
    if (end <= from || end - from > 365 * dayMs || end > new Date()) {
        throw invalid('endAt', 'Choose a past reporting interval of up to 365 days.');
    }
    const { rows: [row] } = await pool.query(`
        WITH search AS (
            SELECT count(*) AS tracked_searches, count(*) FILTER (WHERE EXISTS (
                SELECT 1 FROM public.bookings b WHERE b.search_id = s.id AND b.confirmed_at < $2
            )) AS converted_searches
            FROM public.search_events s WHERE s.created_at >= $1 AND s.created_at < $2
        ), completion AS (
            SELECT count(*) AS eligible_confirmed_bookings,
                count(*) FILTER (WHERE completed_at < $2) AS completed_bookings
            FROM public.bookings WHERE end_at >= $1 AND end_at < $2 AND confirmed_at < $2
        ), ratings AS (
            SELECT count(*) AS satisfaction_rating_count, avg(f.satisfaction_rating) AS satisfaction,
                count(f.match_rating) FILTER (WHERE b.search_id IS NOT NULL) AS match_rating_count,
                avg(f.match_rating) FILTER (WHERE b.search_id IS NOT NULL) AS match_accuracy
            FROM public.booking_feedback f JOIN public.bookings b ON b.id = f.booking_id
            WHERE f.created_at >= $1 AND f.created_at < $2 AND b.completed_at < $2
        )
        SELECT (SELECT count(*) FROM public.users WHERE self_registered AND role <> 'admin' AND created_at < $2) AS registered_users,
            search.*, completion.*, ratings.* FROM search CROSS JOIN completion CROSS JOIN ratings
    `, [from, end]);
    const counts = {
        registeredUsers: Number(row.registered_users),
        trackedSearches: Number(row.tracked_searches),
        convertedSearches: Number(row.converted_searches),
        matchRatingCount: Number(row.match_rating_count),
        eligibleConfirmedBookings: Number(row.eligible_confirmed_bookings),
        completedBookings: Number(row.completed_bookings),
        satisfactionRatingCount: Number(row.satisfaction_rating_count),
    };
    res.json({
        data: {
            asOf: end, registeredUsers: counts.registeredUsers,
            searchToBookingRate: counts.trackedSearches ? counts.convertedSearches / counts.trackedSearches : null,
            averageMatchAccuracyScore: row.match_accuracy === null ? null : Number(row.match_accuracy),
            bookingCompletionRate: counts.eligibleConfirmedBookings ? counts.completedBookings / counts.eligibleConfirmedBookings : null,
            userSatisfactionScore: row.satisfaction === null ? null : Number(row.satisfaction),
            counts,
        },
    });
});
