import { Router } from 'express';
import pool, { transaction } from '../db.js';
import { ApiError, invalid, notFound, rateLimit } from '../http.js';
import { audit, pageRows } from '../queries.js';
import { notifyEvent } from '../requests.js';
import { authUser, databaseRole, memberRole, requireRoles } from '../sessions.js';
import { boolean, choice, isId, only, phone, text } from '../validation.js';

export const applicationRoutes = Router();
export const adminManagementRoutes = Router();

const applicationStatus = ['pending', 'approved', 'rejected'];
const roles = ['user', 'owner', 'admin'];

function applicationData(row) {
    return {
        id: row.id,
        userId: row.applicant_id,
        organisationName: row.workspace_name,
        city: row.city,
        contactPhone: row.contact_phone,
        message: row.message,
        status: row.status,
        appliedAt: row.applied_at,
        reviewedAt: row.reviewed_at,
        reviewedBy: row.reviewed_by,
        reviewReason: row.review_reason,
    };
}

applicationRoutes.get('/me', requireRoles('user', 'owner'), async (req, res) => {
    const { rows: [application] } = await pool.query(`
        SELECT * FROM public.owner_applications WHERE applicant_id = $1
        ORDER BY applied_at DESC, id DESC LIMIT 1
    `, [req.account.id]);
    res.json({ data: application ? applicationData(application) : null });
});

applicationRoutes.post('/', requireRoles('user'), rateLimit('application', 8, 3600, (req) => req.account.id), async (req, res) => {
    only(req.body, ['organisationName', 'city', 'contactPhone', 'message']);
    const { organisationName, city, contactPhone, message } = req.body;
    const form = [text(organisationName, 'organisationName', 160), text(city, 'city', 120),
        phone(contactPhone, 'contactPhone'), text(message, 'message', 2000)];
    try {
        const application = await transaction(async (client) => {
            const { rowCount } = await client.query(`
                SELECT id FROM public.users WHERE id = $1 AND role = 'user' AND account_status = 'active' FOR UPDATE
            `, [req.account.id]);
            if (!rowCount) throw new ApiError(403, 'FORBIDDEN', 'This account cannot apply for owner access.');
            const { rows: [row] } = await client.query(`
                INSERT INTO public.owner_applications (applicant_id, workspace_name, city, contact_phone, message)
                VALUES ($1, $2, $3, $4, $5) RETURNING *
            `, [req.account.id, ...form]);
            await notifyEvent(client, {
                actor: req.account, resource: 'owner_application', id: row.id, event: 'owner_application.submitted',
            }, { administrators: true });
            return applicationData(row);
        });
        res.status(201).json({ data: application });
    } catch (error) {
        if (error.constraint === 'owner_applications_one_pending') {
            throw new ApiError(409, 'APPLICATION_PENDING', 'You already have an application under review.');
        }
        throw error;
    }
});

adminManagementRoutes.get('/users', async (req, res) => {
    only(req.query, ['role', 'page', 'pageSize']);
    const role = req.query.role === undefined ? null : databaseRole(choice(req.query.role, 'role', roles));
    res.json(await pageRows(pool, req.query, {
        columns: 'id, full_name, email, role, account_status, created_at',
        from: 'FROM public.users WHERE ($1::text IS NULL OR role = $1)',
        order: 'created_at DESC, id DESC',
        values: [role],
    }, (row) => ({ ...authUser(row), role: memberRole(row.role), status: row.account_status, createdAt: row.created_at })));
});

adminManagementRoutes.get('/owner-applications', async (req, res) => {
    only(req.query, ['status', 'page', 'pageSize']);
    const status = req.query.status === undefined ? null : choice(req.query.status, 'status', applicationStatus);
    res.json(await pageRows(pool, req.query, {
        columns: '*',
        from: 'FROM public.owner_applications WHERE ($1::text IS NULL OR status = $1)',
        order: 'applied_at DESC, id DESC',
        values: [status],
    }, applicationData));
});

adminManagementRoutes.patch('/owner-applications/:id', async (req, res) => {
    if (!isId(req.params.id)) throw notFound('Application not found.');
    only(req.body, ['decision', 'reason']);
    const { decision } = req.body;
    const status = choice(decision, 'decision', ['approve', 'reject']) === 'approve' ? 'approved' : 'rejected';
    const reason = text(req.body.reason, 'reason', 1000, { optional: decision === 'approve' });
    const application = await transaction(async (client) => {
        const { rows: [applicant] } = await client.query(`
            SELECT u.id, u.role, u.account_status FROM public.users u
            JOIN public.owner_applications a ON a.applicant_id = u.id WHERE a.id = $1 FOR UPDATE OF u
        `, [req.params.id]);
        if (!applicant) throw notFound('Application not found.');
        const { rows: [row] } = await client.query(`
            UPDATE public.owner_applications SET status = $2, reviewed_by = $3,
                reviewed_at = clock_timestamp(), review_reason = $4
            WHERE id = $1 AND status = 'pending' RETURNING *
        `, [req.params.id, status, req.account.id, reason]);
        if (!row) throw new ApiError(409, 'INVALID_TRANSITION', 'This application has already been reviewed.');
        if (decision === 'approve') {
            if (applicant.role !== 'user' || applicant.account_status !== 'active') {
                throw new ApiError(409, 'INVALID_TRANSITION', 'The applicant account is no longer eligible.');
            }
            await client.query(`
                UPDATE public.users SET role = 'space_owner', updated_at = clock_timestamp() WHERE id = $1
            `, [applicant.id]);
        }
        await notifyEvent(client, {
            actor: req.account, resource: 'owner_application', id: row.id, event: `owner_application.${status}`,
        }, { recipients: [applicant.id] });
        return applicationData(row);
    });
    res.json({ data: application });
});

function amenitySlug(value) {
    const slug = text(value, 'slug', 60);
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
        throw invalid('slug', 'Use lowercase words, numbers and hyphens.');
    }
    return slug;
}

function amenityData({ id, slug, name, active }) {
    return { id, slug, name, active };
}

adminManagementRoutes.get('/amenities', async (req, res) => {
    only(req.query, ['active', 'page', 'pageSize']);
    const active = req.query.active === undefined ? null : choice(req.query.active, 'active', ['true', 'false']) === 'true';
    res.json(await pageRows(pool, req.query, {
        columns: 'id, slug, name, active',
        from: 'FROM public.amenities WHERE ($1::boolean IS NULL OR active = $1)',
        order: 'slug, id',
        values: [active],
    }, amenityData));
});

adminManagementRoutes.post('/amenities', async (req, res) => {
    only(req.body, ['slug', 'name', 'active']);
    const name = text(req.body.name, 'name', 120);
    const slug = amenitySlug(req.body.slug);
    const active = req.body.active === undefined ? true : boolean(req.body.active, 'active');
    const data = await transaction(async (client) => {
        const { rows: [row] } = await client.query(`
            INSERT INTO public.amenities (slug, name, active) VALUES ($1, $2, $3)
            ON CONFLICT (slug) DO NOTHING RETURNING *
        `, [slug, name, active]);
        if (!row) throw new ApiError(409, 'SLUG_TAKEN', 'This amenity slug already exists.');
        await audit(client, { actor: req.account, resource: 'amenity', id: row.id, event: 'amenity.created' });
        return amenityData(row);
    });
    res.status(201).json({ data });
});

adminManagementRoutes.patch('/amenities/:id', async (req, res) => {
    if (!isId(req.params.id)) throw notFound('Amenity not found.');
    only(req.body, ['slug', 'name', 'active']);
    const name = req.body.name === undefined ? null : text(req.body.name, 'name', 120);
    const active = req.body.active === undefined ? null : boolean(req.body.active, 'active');
    const slug = req.body.slug === undefined ? null : amenitySlug(req.body.slug);
    const data = await transaction(async (client) => {
        const { rows: [existing] } = await client.query(
            'SELECT * FROM public.amenities WHERE id = $1 FOR UPDATE', [req.params.id],
        );
        if (!existing) throw notFound('Amenity not found.');
        if (slug && slug !== existing.slug) throw invalid('slug', 'Keep the original amenity slug.');
        const { rows: [row] } = await client.query(`
            UPDATE public.amenities SET name = COALESCE($2, name), active = COALESCE($3, active)
            WHERE id = $1 RETURNING *
        `, [existing.id, name, active]);
        await audit(client, { actor: req.account, resource: 'amenity', id: row.id, event: 'amenity.updated' });
        return amenityData(row);
    });
    res.json({ data });
});
