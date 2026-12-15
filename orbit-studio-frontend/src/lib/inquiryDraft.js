export const inquiryDraftKey = 'flexo:inquiry-draft';
export const inquiryTypes = {tour: 'Workspace tour', general: 'A question about the space', manager_meeting: 'Meet the space manager', team_intro: 'Connect with a similar team'};

export function readInquiryDraft(storage, ownerId, params) {
    const initial = {workspaceId: params.get('workspaceId') || '', type: Object.hasOwn(inquiryTypes, params.get('type')) ? params.get('type') : 'tour', message: '', requestedLocal: '', workStyles: [], attempt: null};
    try {
        const saved = JSON.parse(storage.getItem(inquiryDraftKey));
        if (!saved || saved.version !== 1 || (saved.ownerId != null && String(saved.ownerId) !== ownerId)) return initial;
        return {
            workspaceId: params.get('workspaceId') || (typeof saved.workspaceId === 'string' ? saved.workspaceId.slice(0, 80) : ''),
            type: Object.hasOwn(inquiryTypes, params.get('type')) ? params.get('type') : Object.hasOwn(inquiryTypes, saved.type) ? saved.type : 'tour',
            message: typeof saved.message === 'string' ? saved.message.slice(0, 3000) : '',
            requestedLocal: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(saved.requestedLocal) ? saved.requestedLocal : '',
            workStyles: Array.isArray(saved.workStyles) ? saved.workStyles.filter(value=>['quiet','collaborative','client_facing','hybrid'].includes(value)) : [],
            attempt: typeof saved.attempt?.key === 'string' && typeof saved.attempt?.fingerprint === 'string' ? saved.attempt : null,
        };
    } catch { return initial; }
}

export function writeInquiryDraft(storage, ownerId, draft) {
    try { storage.setItem(inquiryDraftKey, JSON.stringify({...draft, version: 1, ownerId})); } catch { /* The editable draft remains available in this tab. */ }
}

export function inquiryPayload(draft, now = Date.now()) {
    const fields = {};
    if (!draft.workspaceId) fields.workspaceId = 'Choose an available workspace.';
    if (!Object.hasOwn(inquiryTypes, draft.type)) fields.type = 'Choose a request type.';
    if (!draft.message.trim()) fields.message = 'Tell the owner a little about what you need.';
    if (draft.message.trim().length > 3000) fields.message = 'Use 3,000 characters or fewer.';
    const payload = {workspaceId: draft.workspaceId, type: draft.type, message: draft.message.trim()};
    if (draft.type === 'team_intro' && draft.workStyles?.length) payload.workStyles = draft.workStyles;
    if (['tour','manager_meeting'].includes(draft.type) && draft.requestedLocal) {
        const date = new Date(draft.requestedLocal);
        if (Number.isNaN(+date) || +date <= now) fields.requestedStartAt = 'Choose a future time, or leave it blank.';
        else payload.requestedStartAt = date.toISOString();
    }
    return {payload, fields};
}

export function attemptFor(payload, previous, makeKey = () => crypto.randomUUID()) {
    const fingerprint = JSON.stringify(payload);
    return previous?.fingerprint === fingerprint ? previous : {key: makeKey(), fingerprint};
}
