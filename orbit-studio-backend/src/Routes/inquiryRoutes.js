import { Router } from 'express';
import pool from '../db.js';
import { invalid, rateLimit } from '../http.js';
import {
    closeInquiry, createInquiry, inquiryColumns, inquiryJoin, inquiryStatuses, inquirySummary,
    readInquiry, replyToInquiry, respondToInquiry, teamCandidates,
} from '../inquiries.js';
import { pageRows } from '../queries.js';
import { createOnce } from '../requests.js';
import { choice, isId, only } from '../validation.js';

export const inquiryRoutes = Router();
export const ownerInquiryRoutes = Router();

inquiryRoutes.post('/', rateLimit('inquiry', 30, 3600, (req) => req.account.id), async (req, res) => {
    const result = await createOnce(req, 'inquiry', (client) => createInquiry(client, req.body, req.account));
    res.status(result.status).type('application/json').send(result.body);
});

function inquiryList(req, owner) {
    only(req.query, ['page', 'pageSize', ...(owner ? ['status', 'workspaceId'] : [])]);
    const where = [owner ? 'w.owner_id = $1' : '(i.requester_id = $1 OR p.target_user_id = $1)'];
    const values = [req.account.id];
    if (req.query.status !== undefined) {
        where.push(`i.status = $${values.push(choice(req.query.status, 'status', inquiryStatuses))}`);
    }
    if (req.query.workspaceId !== undefined) {
        if (!isId(req.query.workspaceId)) throw invalid('workspaceId', 'Choose a workspace.');
        where.push(`i.workspace_id = $${values.push(req.query.workspaceId)}`);
    }
    return pageRows(pool, req.query, {
        columns: inquiryColumns, from: inquiryJoin + ' WHERE ' + where.join(' AND '),
        order: 'i.updated_at DESC, i.id DESC', values,
    }, (row) => inquirySummary(row, req.account));
}

inquiryRoutes.get('/', async (req, res) => res.json(await inquiryList(req, false)));
ownerInquiryRoutes.get('/', async (req, res) => res.json(await inquiryList(req, true)));

function inquiryDetails(scope) {
    return async (req, res) => {
        res.json({ data: await readInquiry(req.params.id, req.account, scope) });
    };
}

inquiryRoutes.get('/:id', inquiryDetails('read'));
ownerInquiryRoutes.get('/:id', inquiryDetails('owner'));

ownerInquiryRoutes.get('/:id/team-candidates', async (req, res) => {
    res.json({ data: await teamCandidates(req.params.id, req.account) });
});

ownerInquiryRoutes.patch('/:id/respond', async (req, res) => {
    res.json({ data: await respondToInquiry(req.params.id, req.account, req.body) });
});

inquiryRoutes.patch('/:id/reply', async (req, res) => {
    only(req.body, ['decision']);
    const decision = choice(req.body.decision, 'decision', ['accepted', 'declined']);
    res.json({ data: await replyToInquiry(req.params.id, req.account, decision) });
});

function closeRequest(scope) {
    return async (req, res) => {
        only(req.body, []);
        res.json({ data: await closeInquiry(req.params.id, req.account, scope) });
    };
}

inquiryRoutes.patch('/:id/close', closeRequest('close'));
ownerInquiryRoutes.patch('/:id/close', closeRequest('owner'));
