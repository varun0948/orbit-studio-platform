import pool from './db.js';
import { publicUrl } from './delivery.js';
import { bookingEmailTemplate, emailArtwork } from './Services/EmailTemplates.js';
import { isId } from './validation.js';

const bookingCopy = {
    'booking.requested': {
        title: 'Booking request received',
        message: 'We sent your request to the workspace owner for review. Open your booking to check its latest status.',
        ownerTitle: 'New booking request',
        ownerMessage: 'A member requested time at your workspace. Review the request in your owner dashboard.',
    },
    'booking.confirmed': {
        title: 'Booking confirmed',
        message: 'Your workspace booking has been successfully confirmed.',
        ownerMessage: 'The booking is confirmed. Open it in your owner dashboard to review the details.',
    },
    'booking.rejected': {
        title: 'Booking request declined',
        message: 'The workspace owner declined this request. Open your booking to see the update.',
        ownerMessage: 'The request was declined. The details are available in your owner dashboard.',
    },
    'booking.cancelled': {
        title: 'Booking cancelled',
        message: 'This booking was cancelled. Open it to see the latest details.',
    },
    'booking.expired': {
        title: 'Booking request expired',
        message: 'The requested start time passed before the booking was confirmed.',
    },
    'booking.completed': {
        title: 'Booking completed',
        message: 'This booking has been marked complete. The details are available in your booking history.',
    },
};

export async function bookingEmailMessage(info, reference) {
    const copy = bookingCopy[info.event_type];
    if (!copy || !isId(info.resource_id)) return null;

    const { rows: [booking] } = await pool.query(`
        SELECT b.workspace_name, b.time_zone, b.start_at, b.end_at, b.party_size, b.total_minor, b.currency,
            b.customer_id, w.owner_id, w.images->0->>'url' AS image_url
        FROM public.bookings b JOIN public.workspaces w ON w.id = b.workspace_id
        WHERE b.id = $1
    `, [info.resource_id]);
    if (!booking) return null;

    const isCustomer = booking.customer_id === info.recipient_id;
    const isOwner = !isCustomer && booking.owner_id === info.recipient_id && info.role === 'space_owner';
    if (!isCustomer && !isOwner) return null;

    const title = (isOwner && copy.ownerTitle) || copy.title;
    const message = (isOwner && copy.ownerMessage) || copy.message;
    const actionLabel = isOwner && info.event_type === 'booking.requested' ? 'Review request' : 'View booking';
    const portal = isOwner ? '/owner' : '/account';
    const bookingUrl = publicUrl(`${portal}/bookings/${encodeURIComponent(info.resource_id)}`);
    const imageUrl = booking.image_url && URL.canParse(booking.image_url, bookingUrl)
        ? new URL(booking.image_url, bookingUrl) : null;
    const photoUrl = imageUrl?.protocol === 'https:' && imageUrl.origin === bookingUrl.origin
        ? imageUrl.href : null;
    const schedule = new Intl.DateTimeFormat('en-IN', {
        timeZone: booking.time_zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
        hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short',
    });
    const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: booking.currency });
    const totalAmount = price.format(Number(booking.total_minor) / 100);
    const details = [
        ['Workspace', booking.workspace_name],
        ['When', schedule.formatRange(booking.start_at, booking.end_at)],
        ['Guests', booking.party_size],
        ['Quoted total', totalAmount],
    ];
    const confirmed = info.event_type === 'booking.confirmed';
    const date = new Intl.DateTimeFormat('en-IN', {
        timeZone: booking.time_zone, day: 'numeric', month: 'short', year: 'numeric',
    });
    const time = new Intl.DateTimeFormat('en-IN', {
        timeZone: booking.time_zone, hour: 'numeric', minute: '2-digit', hour12: true, timeZoneName: 'short',
    });
    const subject = `${title} | Orbit Studio`;
    const summary = details.map(([label, value]) => `${label}: ${value}`).join('\n');
    return {
        channel: 'email', reference, to: info.email, subject,
        body: `${title}\n\n${message}\n\n${summary}\n\n${actionLabel}\n${bookingUrl}`,
        html: bookingEmailTemplate({
            title: subject, heading: title, message, confirmed, actionLabel, bookingUrl: bookingUrl.href, photoUrl,
            details: {
                workspace: booking.workspace_name,
                date: date.formatRange(booking.start_at, booking.end_at),
                time: time.formatRange(booking.start_at, booking.end_at),
                guests: booking.party_size + (booking.party_size === 1 ? ' Person' : ' People'),
                total: totalAmount,
            },
        }),
        attachments: emailArtwork(confirmed ? 'confirmed' : 'booking', !photoUrl),
    };
}
