import { Router } from 'express';
import pool, { transaction } from '../db.js';
import { invalid, noStore } from '../http.js';
import { withdrawIntroductions } from '../inquiries.js';
import { authUser, memberRole } from '../sessions.js';
import { boolean, only, phone, styleTags, text } from '../validation.js';

const router = Router();
router.use(noStore);

function profileData(account, sessionRole) {
    return {
        ...authUser(account),
        role: memberRole(sessionRole),
        phone: account.phone,
        phoneVerified: account.phone_verified_at !== null,
        emailNotifications: account.email_notifications,
        smsNotifications: false,
        teamName: account.team_name,
        workStyles: account.work_styles,
        introOptIn: account.intro_opt_in,
    };
}

router.get('/', async (req, res) => {
    const { rows: [account] } = await pool.query('SELECT * FROM public.users WHERE id = $1', [req.account.id]);
    res.json({ data: profileData(account, req.account.role) });
});

const fields = ['full_name', 'phone', 'emailNotifications', 'smsNotifications', 'teamName', 'workStyles', 'introOptIn'];

router.patch('/', async (req, res) => {
    const body = req.body;
    only(body, fields);
    const updated = await transaction(async (client) => {
        const { rows: [current] } = await client.query('SELECT * FROM public.users WHERE id = $1 FOR NO KEY UPDATE', [req.account.id]);
        const next = profileData(current, req.account.role);
        if ('full_name' in body) next.full_name = text(body.full_name, 'full_name', 120);
        if ('phone' in body) next.phone = body.phone === null ? null : phone(body.phone);
        if ('teamName' in body) next.teamName = text(body.teamName, 'teamName', 120, { optional: true });
        if ('workStyles' in body) next.workStyles = styleTags(body.workStyles);
        for (const field of ['introOptIn', 'emailNotifications']) {
            if (field in body) next[field] = boolean(body[field], field);
        }

        if ('smsNotifications' in body && boolean(body.smsNotifications, 'smsNotifications')) {
            throw invalid('smsNotifications', 'Orbit Studio sends updates by email.');
        }
        const phoneChanged = next.phone !== current.phone;
        if (current.intro_opt_in && !next.introOptIn) await withdrawIntroductions(client, req.account);
        if (next.introOptIn && (!next.teamName || next.workStyles.length === 0)) {
            throw invalid('introOptIn', 'Enter a team name and at least one work style to opt in.');
        }

        const { rows: [account] } = await client.query(`
            UPDATE public.users SET full_name = $2, phone = $3, phone_verified_at = $4,
                email_notifications = $5, sms_notifications = false, team_name = $6, work_styles = $7,
                intro_opt_in = $8, updated_at = clock_timestamp()
            WHERE id = $1 RETURNING *
        `, [current.id, next.full_name, next.phone, phoneChanged ? null : current.phone_verified_at,
            next.emailNotifications, next.teamName, next.workStyles, next.introOptIn]);
        return profileData(account, req.account.role);
    });
    res.json({ data: updated });
});

export default router;
