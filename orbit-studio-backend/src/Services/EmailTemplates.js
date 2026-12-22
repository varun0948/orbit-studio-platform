import {readFileSync} from 'node:fs';

const ink = '#102b22';
const green = '#11512e';
const tint = '#e3f1e7';
const line = '#d8e4db';
const muted = '#42524e';
const assetFiles = {
    orbit: 'orbit.png', 'orbit-white': 'orbit-white.png', corner: 'corner.png',
    verify: 'verify.png', reset: 'reset.png', booking: 'booking.png', confirmed: 'confirmed.png',
    workspace: 'workspace.jpg', copy: 'copy.png',
};
const assets = new Map(Object.entries(assetFiles).map(([id, filename]) => [id, {
    filename, cid: 'orbit-' + id + '@orbit-studio.invalid',
    contentType: filename.endsWith('.jpg') ? 'image/jpeg' : 'image/png',
    content: readFileSync(new URL('./email-assets/' + filename, import.meta.url)),
}]));

const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

function artwork(id, width, height, style = '') {
    return `<img src="cid:${assets.get(id).cid}" width="${width}" height="${height}" alt="" style="display:block;border:0;${style}">`;
}

export function emailArtwork(badge, includeWorkspacePhoto = false) {
    return ['orbit', 'orbit-white', 'corner', badge, ...(badge === 'verify' ? ['copy'] : []),
        ...(includeWorkspacePhoto ? ['workspace'] : [])].map(id => assets.get(id));
}

function button(label, url) {
    return `<table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:0 auto;">
        <tr><td align="center" bgcolor="${green}" style="border-radius:12px;">
            <a href="${escapeHtml(url)}" style="display:inline-block;padding:15px 32px;color:#ffffff;
                font:700 17px/1.25 Arial,sans-serif;text-decoration:none;">${escapeHtml(label)} &nbsp;&#8594;</a>
        </td></tr>
    </table>`;
}

const teamSignature = `<p style="margin:0;text-align:center;font-size:16px;line-height:1.5;">
    <strong style="color:${green};">Happy Coworking!</strong><br>&mdash; The Orbit Studio Team</p>`;

function emailLayout({title, heading, message, badge, content, signature = teamSignature}) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="color-scheme" content="light only">
    <title>${escapeHtml(title)}</title>
    <style>
        @media screen and (max-width: 480px) {
            .orbit-gutter { padding: 8px !important; }
            .orbit-body, .orbit-signature { padding-left: 15px !important; padding-right: 15px !important; }
            .orbit-corner { width: 20px !important; }
            .orbit-corner img, .orbit-footer-divider { display: none !important; }
            .orbit-heading { font-size: 28px !important; }
            .orbit-otp { font-size: 30px !important; }
            .orbit-photo, .orbit-booking { display: block !important; width: auto !important; padding: 12px !important; }
            .orbit-photo img { margin: 0 auto !important; }
            .orbit-footer-brand, .orbit-footer-line { display: block !important; padding: 5px 12px !important; }
        }
    </style>
</head>
<body bgcolor="#ffffff" style="margin:0;padding:0;background-color:#ffffff;color:${ink};font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff">
<tr><td class="orbit-gutter" align="center" style="padding:20px 12px;">
    <!--[if mso]><table role="presentation" width="640" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff"
        style="max-width:640px;border:1px solid ${line};border-radius:16px;overflow:hidden;">
        <tr><td>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                    <td class="orbit-corner" valign="top" width="110">${artwork('corner', 110, 100)}</td>
                    <td align="center" style="padding:25px 4px 23px;">
                        <table role="presentation" align="center" cellpadding="0" cellspacing="0">
                            <tr><td style="padding-right:8px;">${artwork('orbit', 52, 40)}</td>
                                <td style="font-size:28px;font-weight:700;letter-spacing:-0.8px;">Orbit Studio</td></tr>
                        </table>
                        <p style="margin:3px 0 0;font-size:12px;color:${muted};">Smart Coworking Space Management</p>
                    </td>
                    <td class="orbit-corner" width="110">&nbsp;</td>
                </tr>
            </table>
        </td></tr>
        <tr><td class="orbit-body" style="padding:0 30px 3px;font-size:16px;line-height:1.45;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                    <td valign="middle"><div style="border-top:1px solid ${line};font-size:0;">&nbsp;</div></td>
                    <td width="96" align="center">${artwork(badge, 76, 76)}</td>
                    <td valign="middle"><div style="border-top:1px solid ${line};font-size:0;">&nbsp;</div></td>
                </tr>
            </table>
            <h1 class="orbit-heading" style="margin:15px 0 8px;text-align:center;font-size:37px;line-height:1.15;letter-spacing:-1px;">${heading}</h1>
            <p style="margin:0 0 25px;text-align:center;font-size:17px;line-height:1.45;color:${muted};">${message}</p>
            ${content}
        </td></tr>
        <tr><td class="orbit-signature" style="padding:20px 30px 22px;">${signature}</td></tr>
        <tr><td bgcolor="#103725" style="border-radius:13px;padding:13px 10px;color:#ffffff;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="color:#ffffff;">
                <tr><td class="orbit-footer-brand" align="center">
                        <table role="presentation" align="center" cellpadding="0" cellspacing="0">
                            <tr><td style="padding-right:8px;">${artwork('orbit-white', 36, 28)}</td>
                                <td style="font-size:18px;font-weight:700;">Orbit Studio</td></tr>
                        </table>
                    </td>
                    <td class="orbit-footer-divider" width="1" bgcolor="#94ae9f">&nbsp;</td>
                    <td class="orbit-footer-line" align="center" style="font-size:14px;padding:0 6px;">Work Smart. Grow Together.</td>
                </tr>
            </table>
        </td></tr>
    </table>
    <!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}

export function otpEmailTemplate({code, minutes}) {
    return emailLayout({
        title: 'Verify your email | Orbit Studio',
        heading: 'Email Verification',
        message: 'Your one-time password (OTP) for Orbit Studio is:',
        badge: 'verify',
        content: `<table role="presentation" align="center" width="100%" cellspacing="0" cellpadding="0" style="max-width:340px;margin:0 auto;">
            <tr><td align="center" bgcolor="${tint}" style="background:${tint};border-radius:13px;padding:16px 8px;">
                <strong class="orbit-otp" dir="ltr" style="display:inline-block;color:${ink};font:700 38px/1.2 monospace;
                    letter-spacing:0.27em;padding-left:0.27em;white-space:nowrap;-webkit-user-select:all;user-select:all;">${escapeHtml(code)}</strong>
            </td></tr></table>
            <p style="margin:12px 0 0;text-align:center;font-size:14px;color:${muted};">
             
            <p style="margin:20px 0 0;text-align:center;">This OTP is valid for <strong style="color:${green};">${escapeHtml(minutes)} minutes.</strong></p>
            <p style="margin:20px 0 0;padding-top:18px;border-top:1px solid ${line};text-align:center;font-style:italic;color:${muted};">
                If you didn&rsquo;t request this code, you can safely ignore this email.</p>`,
    });
}

export function bookingEmailTemplate({title, heading, message, confirmed, details, actionLabel, bookingUrl, photoUrl}) {
    const {workspace, date, time, guests, total} = details;
    const photo = photoUrl
        ? `<img src="${escapeHtml(photoUrl)}" width="188" alt="" style="display:block;width:100%;max-width:188px;height:auto;border:0;border-radius:10px;">`
        : artwork('workspace', 188, 141, 'width:100%;max-width:188px;height:auto;border-radius:10px;');
    return emailLayout({
        title,
        heading: confirmed ? `Booking <span style="color:${green};">Confirmed!</span>` : escapeHtml(heading),
        message: escapeHtml(message),
        badge: confirmed ? 'confirmed' : 'booking',
        content: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff"
            style="margin:0 0 18px;border:1px solid ${line};border-radius:12px;"><tr>
            <td class="orbit-photo" width="34%" valign="middle" style="padding:10px;">${photo}</td>
            <td class="orbit-booking" valign="middle" style="padding:12px 16px 12px 3px;">
                <p style="margin:0 0 8px;font-size:20px;font-weight:700;line-height:1.2;">${escapeHtml(workspace)}</p>
                <p style="margin:0 0 5px;font-size:15px;">&#128197;&nbsp; ${escapeHtml(date)}</p>
                <p style="margin:0 0 5px;font-size:15px;">&#9719;&nbsp; ${escapeHtml(time)}</p>
                <p style="margin:0 0 8px;font-size:15px;">&#128101;&nbsp; ${escapeHtml(guests)}</p>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid ${line};"><tr>
                    <td style="padding:8px 8px 0 0;font-size:15px;font-weight:700;">Total Amount</td>
                    <td align="right" style="padding-top:8px;color:${green};font-size:22px;font-weight:700;">${escapeHtml(total)}</td>
                </tr></table>
            </td></tr></table>
            ${button(actionLabel, bookingUrl)}`,
    });
}

export function passwordResetEmailTemplate({resetUrl, minutes}) {
    return emailLayout({
        title: 'Reset your password | Orbit Studio',
        heading: 'Reset Your Password',
        message: 'We received a request to reset your password for your Orbit Studio account.',
        badge: 'reset',
        content: `${button('Reset Password', resetUrl)}
            <p style="margin:22px 0;text-align:center;">This link will expire in <strong style="color:${green};">${escapeHtml(minutes)} minutes.</strong></p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${tint}" style="border-radius:12px;">
                <tr><td align="center" style="padding:14px 12px;color:${ink};font-size:15px;font-weight:700;">
                    &#10003;&nbsp; If you didn&rsquo;t request this, you can safely ignore this email.
                </td></tr>
            </table>`,
        signature: '<p style="margin:0;font-size:16px;line-height:1.5;">Best Regards,<br>The Orbit Studio Team</p>',
    });
}

export function welcomeEmailTemplate({name = 'there'} = {}) {
    return emailLayout({
        title: 'Welcome to Orbit Studio',
        heading: 'Welcome aboard, ' + escapeHtml(name) + '!',
        message: 'We&rsquo;re excited to have you with us. Your journey towards a better space starts here.',
        badge: 'verify',
        content: '<p style="margin:0;text-align:center;font-weight:700;">Your space. Your vision. Your Orbit.</p>',
    });
}
