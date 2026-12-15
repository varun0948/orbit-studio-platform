import assert from 'node:assert/strict';
import {test} from 'node:test';
import {intervalInputs, localInput, restoreBookingSelection, zonedInstant} from '../src/lib/workspace.js';
import {inquiryPayload} from '../src/lib/inquiryDraft.js';

test('workspace-local times convert to UTC and back without using the browser zone',()=>{
    assert.equal(zonedInstant('2026-11-24T09:30','Asia/Kolkata'),'2026-11-24T04:00:00.000Z');
    assert.equal(localInput('2026-11-24T04:00:00.000Z','Asia/Kolkata'),'2026-11-24T09:30');
    assert.equal(zonedInstant('2026-11-24T09:30','America/New_York'),'2026-11-24T14:30:00.000Z');
});
test('nonexistent and ambiguous clock-change times require a new selection',()=>{
    assert.throws(()=>zonedInstant('2027-03-14T02:30','America/New_York'),/does not exist/);
    assert.throws(()=>zonedInstant('2026-11-01T01:30','America/New_York'),/occurs twice/);
    assert.throws(()=>zonedInstant('2026-02-30T10:00','Asia/Kolkata'),/valid calendar/);
});
test('booking intervals enforce future, half-hour, eight-hour, and horizon limits',()=>{
    const now=Date.parse('2026-11-22T00:00:00Z');
    assert.equal(intervalInputs('2026-11-24T09:00','2026-11-24T17:00','Asia/Kolkata',now).endAt,'2026-11-24T11:30:00.000Z');
    assert.throws(()=>intervalInputs('2026-11-24T09:00','2026-11-24T17:30','Asia/Kolkata',now),/eight hours/);
    assert.throws(()=>intervalInputs('2026-11-24T09:15','2026-11-24T10:00','Asia/Kolkata',now),/half-hour/);
    assert.throws(()=>intervalInputs('2026-11-21T09:00','2026-11-21T10:00','Asia/Kolkata',now),/future/);
    assert.throws(()=>intervalInputs('2027-03-24T09:00','2027-03-24T10:00','Asia/Kolkata',now),/90 days/);
});
test('team introductions send styles and never carry a tour time',()=>{
    const {payload,fields}=inquiryPayload({workspaceId:'42',type:'team_intro',message:'Meet a compatible team.',requestedLocal:'2020-01-01T09:00',workStyles:['quiet']});
    assert.deepEqual(fields,{});
    assert.deepEqual(payload.workStyles,['quiet']);
    assert.equal(Object.hasOwn(payload,'requestedStartAt'),false);
});

test('sign-in restores edited booking dates instead of the original catalog dates',()=>{
    const initial={workspaceId:'9',partySize:'1',notes:''};
    const original={startLocal:'2026-12-01T09:00',endLocal:'2026-12-01T10:00',partySize:'2'};
    const saved={...initial,sourceQuery:'searchId=first',startLocal:'2026-12-02T11:00',endLocal:'2026-12-02T12:00',partySize:'4',notes:'A quiet area.'};
    const restored=restoreBookingSelection(initial,saved,original,'searchId=first');
    assert.equal(restored.startLocal,saved.startLocal);
    assert.equal(restored.partySize,'4');
    assert.equal(restored.notes,'A quiet area.');
});

test('a new catalog search uses its new dates instead of an older saved selection',()=>{
    const initial={workspaceId:'9',notes:''};
    const saved={workspaceId:'9',sourceQuery:'searchId=first',startLocal:'2026-12-02T11:00'};
    const next={startLocal:'2026-12-04T09:00'};
    assert.equal(restoreBookingSelection(initial,saved,next,'searchId=second').startLocal,next.startLocal);
});
