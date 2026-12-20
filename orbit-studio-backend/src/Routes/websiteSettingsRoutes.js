import { Router } from 'express';
import validator from 'validator';
import pool, { transaction } from '../db.js';
import { ApiError, invalid, noStore } from '../http.js';
import { audit } from '../queries.js';
import { integer, only, phone, text } from '../validation.js';

export const websiteSettingsRoutes = Router();
export const adminWebsiteSettingsRoutes = Router();

const fields = [
    'homepageEyebrow', 'homepageTitle', 'homepageDescription', 'contactEmail', 'contactPhone',
    'faq', 'terms', 'privacy', 'cancellation',
];

function optionalText(value, field, max) {
    if (typeof value === 'string' && !value.trim()) return '';
    return text(value, field, max);
}

function faqItems(value) {
    if (!Array.isArray(value) || value.length > 10) throw invalid('faq', 'Enter up to 10 FAQ entries.');
    const items = value.map((entry, index) => {
        only(entry, ['question', 'answer']);
        return {
            question: text(entry.question, 'FAQ question ' + (index + 1), 160),
            answer: text(entry.answer, 'FAQ answer ' + (index + 1), 600),
        };
    });
    if (new Set(items.map(({ question }) => question.toLowerCase())).size !== items.length) {
        throw invalid('faq', 'Use a different question for each FAQ entry.');
    }
    return items;
}

function validateContent(value) {
    only(value, fields);
    const contactEmail = optionalText(value.contactEmail, 'contactEmail', 254);
    if (contactEmail && !validator.isEmail(contactEmail, { allow_utf8_local_part: false })) {
        throw invalid('contactEmail', 'Enter a valid email address.');
    }
    const contactPhone = optionalText(value.contactPhone, 'contactPhone', 16);
    return {
        homepageEyebrow: optionalText(value.homepageEyebrow, 'homepageEyebrow', 80),
        homepageTitle: text(value.homepageTitle, 'homepageTitle', 120),
        homepageDescription: text(value.homepageDescription, 'homepageDescription', 600),
        contactEmail,
        contactPhone: contactPhone ? phone(contactPhone, 'contactPhone') : '',
        faq: faqItems(value.faq),
        terms: text(value.terms, 'terms', 2500),
        privacy: optionalText(value.privacy, 'privacy', 2500),
        cancellation: optionalText(value.cancellation, 'cancellation', 2500),
    };
}

async function readSettings(_req, res) {
    const { rows: [settings] } = await pool.query('SELECT version, content FROM public.website_settings WHERE id = 1');
    res.json({ data: settings });
}

websiteSettingsRoutes.get('/', noStore, readSettings);
adminWebsiteSettingsRoutes.get('/', readSettings);
adminWebsiteSettingsRoutes.patch('/', async (req, res) => {
    only(req.body, ['version', 'content']);
    const version = integer(req.body.version, 'version', 1, 2_147_483_646);
    const content = validateContent(req.body.content);
    const settings = await transaction(async (client) => {
        const { rows: [updated] } = await client.query(
            'UPDATE public.website_settings SET content = $1, version = version + 1 WHERE id = 1 AND version = $2 RETURNING version, content',
            [content, version],
        );
        if (!updated) throw new ApiError(409, 'STALE_VERSION', 'Website settings changed. Reload the published settings before saving.');
        await audit(client, {
            actor: req.account,
            resource: 'website_settings',
            id: 1,
            event: 'website_settings.published',
            metadata: { version: updated.version },
        });
        return updated;
    });
    res.json({ data: settings });
});
