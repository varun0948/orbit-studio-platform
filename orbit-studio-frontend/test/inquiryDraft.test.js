import assert from 'node:assert/strict';
import {test} from 'node:test';
import {attemptFor, inquiryDraftKey, inquiryPayload, readInquiryDraft, writeInquiryDraft} from '../src/lib/inquiryDraft.js';

function storage() {
    const entries = new Map();
    return {getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value)};
}
const draft = {workspaceId: '42', type: 'tour', message: '  A first visit for our team.  ', requestedLocal: '', attempt: null};

test('an ambiguous request reuses its key; changed details get a new key', () => {
    const {payload} = inquiryPayload(draft);
    const first = attemptFor(payload, null, () => 'first-key');
    assert.equal(attemptFor(payload, first, () => 'unexpected-key'), first);
    assert.deepEqual(attemptFor({...payload, message: 'A different request'}, first, () => 'second-key').key, 'second-key');
});

test('a guest draft survives sign-in but a private draft cannot cross accounts', () => {
    const session = storage();
    writeInquiryDraft(session, null, draft);
    assert.equal(readInquiryDraft(session, 'member-a', new URLSearchParams()).message, draft.message);
    writeInquiryDraft(session, 'member-a', draft);
    assert.equal(readInquiryDraft(session, 'member-a', new URLSearchParams()).workspaceId, '42');
    assert.equal(readInquiryDraft(session, 'member-b', new URLSearchParams()).message, '');
    assert.equal(readInquiryDraft(session, null, new URLSearchParams()).message, '');
});

test('restored drafts reject invalid types, dates, and corrupt storage', () => {
    const session = storage();
    session.setItem(inquiryDraftKey, '{corrupt');
    assert.equal(readInquiryDraft(session, null, new URLSearchParams('type=constructor')).type, 'tour');
    writeInquiryDraft(session, null, {...draft, type: 'constructor', requestedLocal: 'not-a-date', message: 'x'.repeat(4000)});
    const restored = readInquiryDraft(session, null, new URLSearchParams());
    assert.equal(restored.type, 'tour');
    assert.equal(restored.requestedLocal, '');
    assert.equal(restored.message.length, 3000);
});

test('a workspace detail link overrides a previously selected space', () => {
    const session = storage();
    writeInquiryDraft(session, null, draft);
    const restored = readInquiryDraft(session, null, new URLSearchParams('workspaceId=99&type=general'));
    assert.equal(restored.workspaceId, '99');
    assert.equal(restored.type, 'general');
});

test('requests validate required fields and future times before sending', () => {
    const invalid = inquiryPayload({...draft, workspaceId: '', message: ' ', requestedLocal: '2020-01-01T09:00'}, Date.UTC(2026, 0));
    assert.deepEqual(Object.keys(invalid.fields).sort(), ['message', 'requestedStartAt', 'workspaceId']);
    const valid = inquiryPayload({...draft, requestedLocal: '2030-01-01T09:00'}, Date.UTC(2026, 0));
    assert.deepEqual(valid.fields, {});
    assert.equal(valid.payload.message, 'A first visit for our team.');
    assert.match(valid.payload.requestedStartAt, /Z$/);
});

test('general questions omit a previously selected visit time', () => {
    const {payload, fields} = inquiryPayload({...draft, type: 'general', requestedLocal: '2020-01-01T09:00'});
    assert.deepEqual(fields, {});
    assert.equal(Object.hasOwn(payload, 'requestedStartAt'), false);
});

test('unavailable session storage does not interrupt editing', () => {
    const blocked = {getItem() {throw new Error('blocked');}, setItem() {throw new Error('blocked');}};
    assert.equal(readInquiryDraft(blocked, null, new URLSearchParams()).type, 'tour');
    assert.doesNotThrow(() => writeInquiryDraft(blocked, null, draft));
});
