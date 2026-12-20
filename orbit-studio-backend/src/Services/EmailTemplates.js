const BRAND = {
    background: "#0B120F",
    card: "#111C16",
    surface: "#17251D",
    accent: "#78B982",
    highlight: "#B7E4B9",
    text: "#F0F5F0",
    muted: "#A8B7AC",
};

const escapeHtml = (value = "") =>
    String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[char]);

const emailLayout = ({ title, greeting, message, content }) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
</head>

<body style="
    margin:0;
    padding:0;
    background:${BRAND.background};
    font-family:Arial,Helvetica,sans-serif;
    color:${BRAND.text};
">

    <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
        style="background:${BRAND.background};padding:40px 16px;">

        <tr>
            <td align="center">

                <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
                    style="
                        max-width:520px;
                        background:${BRAND.card};
                        border:1px solid #26372C;
                        border-radius:12px;
                        overflow:hidden;
                    ">

                    <!-- Top accent -->
                    <tr>
                        <td style="height:3px;background:${BRAND.accent};"></td>
                    </tr>

                    <!-- Logo -->
                    <tr>
                        <td style="padding:30px 32px 24px;border-bottom:1px solid #26372C;">

                            <p style="
                                margin:0;
                                color:${BRAND.highlight};
                                font-size:19px;
                                font-weight:bold;
                                letter-spacing:2px;
                            ">
                                ORBIT STUDIO
                            </p>

                            <p style="
                                margin:7px 0 0;
                                color:${BRAND.muted};
                                font-size:11px;
                                letter-spacing:1px;
                            ">
                                SPACE THAT INSPIRES.
                            </p>

                        </td>
                    </tr>

                    <!-- Main content -->
                    <tr>
                        <td style="padding:34px 32px 36px;">

                            <h2 style="
                                margin:0 0 14px;
                                color:${BRAND.text};
                                font-size:23px;
                                line-height:1.4;
                                font-weight:600;
                            ">
                                ${escapeHtml(greeting)}
                            </h2>

                            <p style="
                                margin:0 0 28px;
                                color:${BRAND.muted};
                                font-size:14px;
                                line-height:1.8;
                            ">
                                ${escapeHtml(message)}
                            </p>

                            ${content}

                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="
                            padding:22px 32px;
                            border-top:1px solid #26372C;
                            text-align:center;
                        ">

                            <p style="
                                margin:0;
                                color:${BRAND.highlight};
                                font-size:12px;
                                font-weight:bold;
                                letter-spacing:1.5px;
                            ">
                                ORBIT STUDIO
                            </p>

                            <p style="
                                margin:8px 0 0;
                                color:${BRAND.muted};
                                font-size:11px;
                                line-height:1.6;
                            ">
                                A better space starts here.
                            </p>

                            <p style="
                                margin:14px 0 0;
                                color:#718077;
                                font-size:10px;
                            ">
                                Automated email. Please do not reply.
                            </p>

                        </td>
                    </tr>

                </table>

            </td>
        </tr>
    </table>

</body>
</html>
`;

export const otpEmailTemplate = ({ name = "there", code }) => {
    const safeCode = escapeHtml(code);

    return emailLayout({
        title: "Verify your email | Orbit Studio",
        greeting: `You're almost in, ${escapeHtml(name)}.`,
        message: "Use the verification code below to complete your email verification.",

        content: `
            <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
                style="
                    background:${BRAND.surface};
                    border:1px solid #294332;
                    border-radius:10px;
                ">
                <tr>
                    <td align="center" style="padding:24px 16px;">

                        <p style="
                            margin:0 0 16px;
                            color:${BRAND.muted};
                            font-size:11px;
                            letter-spacing:1.5px;
                        ">
                            VERIFICATION CODE
                        </p>

                        <p style="
                            margin:0;
                            color:${BRAND.highlight};
                            font-size:32px;
                            font-weight:bold;
                            letter-spacing:7px;
                        ">
                            ${safeCode}
                        </p>

                    </td>
                </tr>
            </table>

            <p style="
                margin:22px 0 0;
                color:${BRAND.muted};
                font-size:12px;
                line-height:1.8;
            ">
                For your security, never share this code with anyone.
                If you didn't request this code, you can safely ignore this email.
            </p>
        `,
    });
};

export const welcomeEmailTemplate = ({ name = "there" }) =>
    emailLayout({
        title: "Welcome to Orbit Studio",
        greeting: `Welcome aboard, ${escapeHtml(name)}!`,
        message: "We're excited to have you with us. Your journey towards a better space starts here.",

        content: `
            <div style="
                padding:20px;
                background:${BRAND.surface};
                border-left:3px solid ${BRAND.accent};
                border-radius:6px;
            ">
                <p style="
                    margin:0;
                    color:${BRAND.highlight};
                    font-size:15px;
                    font-weight:bold;
                    line-height:1.6;
                ">
                    Your space. Your vision. Your Orbit.
                </p>
            </div>
        `,
    });

export const bookingEmailTemplate = ({ title, greeting, message, details, actionLabel, bookingUrl }) =>
    emailLayout({
        title, greeting, message,
        content: `
            <table width="100%" cellpadding="0" cellspacing="0" role="presentation"
                style="background:${BRAND.surface};border:1px solid #294332;border-radius:10px;">
                ${details.map(([label, value]) => `
                <tr>
                    <td style="padding:10px 14px;color:${BRAND.muted};font-size:13px;">${escapeHtml(label)}</td>
                    <td style="padding:10px 14px;color:${BRAND.text};font-size:14px;font-weight:bold;">${escapeHtml(value)}</td>
                </tr>`).join('')}
            </table>
            <table cellpadding="0" cellspacing="0" role="presentation" style="margin-top:24px;">
                <tr>
                    <td align="center" bgcolor="${BRAND.accent}" style="border-radius:6px;">
                        <a href="${escapeHtml(bookingUrl)}" style="display:inline-block;padding:14px 26px;color:#0B120F;text-decoration:none;font-size:13px;font-weight:bold;">
                            ${escapeHtml(actionLabel)}
                        </a>
                    </td>
                </tr>
            </table>
        `,
    });

export const passwordResetEmailTemplate = ({ name = "there", resetUrl }) =>
    emailLayout({
        title: "Reset your password | Orbit Studio",
        greeting: `Need a password reset, ${escapeHtml(name)}?`,
        message: "We received a request to reset your Orbit Studio password.",

        content: `
            <table cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                    <td align="center" bgcolor="${BRAND.accent}" style="border-radius:6px;">

                        <a href="${escapeHtml(resetUrl)}"
                            style="
                                display:inline-block;
                                padding:14px 26px;
                                color:#0B120F;
                                text-decoration:none;
                                font-size:13px;
                                font-weight:bold;
                            ">
                            Reset Password
                        </a>

                    </td>
                </tr>
            </table>

            <p style="
                margin:22px 0 0;
                color:${BRAND.muted};
                font-size:12px;
                line-height:1.8;
            ">
                If you didn't request a password reset, you can ignore this email.
            </p>
        `,
    });