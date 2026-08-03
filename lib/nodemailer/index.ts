import nodemailer from 'nodemailer';
import {
    WELCOME_EMAIL_TEMPLATE,
    NEWS_SUMMARY_EMAIL_TEMPLATE,
    STOCK_ALERT_UPPER_EMAIL_TEMPLATE,
    STOCK_ALERT_LOWER_EMAIL_TEMPLATE,
} from "@/lib/nodemailer/templates";
import { createUnsubscribeToken } from "@/lib/unsubscribe-token";
// WelcomeEmailData is a global ambient type (see types/global.d.ts)

export const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.NODEMAILER_EMAIL!,
        pass: process.env.NODEMAILER_PASSWORD!,
    }
})

const SITE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://wows.shainwaiyan.com';

/** Gmail rewrites `From` to the authenticated mailbox anyway, so default to it. */
const FROM_ADDRESS = process.env.NODEMAILER_EMAIL || 'wows@shainwaiyan.com';

/**
 * Fills `{{placeholder}}` slots.
 *
 * Uses a global replace rather than `String.replace(string, …)`, which swaps
 * only the first occurrence — several templates reference `{{dashboardUrl}}`
 * more than once, and the later ones were silently left as literal text.
 */
function fillTemplate(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce(
        (html, [key, value]) => html.replaceAll(`{{${key}}}`, value),
        template,
    );
}

/**
 * For values that came from a user rather than from us.
 *
 * Applied per value rather than inside `fillTemplate`, because two slots are
 * deliberately HTML — `intro` and `newsContent` are model-generated markup that
 * the templates are built to render. Escaping everything would turn those into
 * a wall of visible tags; escaping nothing puts an alert's free-text company
 * name into an email as live markup.
 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Every template's footer carries these. */
function footerValues(unsubscribe: { label: string; url: string }) {
    return {
        unsubscribeLabel: unsubscribe.label,
        unsubscribeUrl: unsubscribe.url,
        dashboardUrl: SITE_URL,
        year: String(new Date().getFullYear()),
    };
}

/** The signed, session-free opt-out link for the daily digest. */
export function unsubscribeUrlFor(userId: string): string {
    return `${SITE_URL}/unsubscribe?token=${encodeURIComponent(createUnsubscribeToken(userId))}`;
}

export const sendWelcomeEmail = async ({ email, name, intro, userId }: WelcomeEmailData & { userId?: string }) => {
    const htmlTemplate = fillTemplate(WELCOME_EMAIL_TEMPLATE, {
        // The display name is whatever the sign-up form was given; `intro` is
        // model-generated markup the template is meant to render.
        name: escapeHtml(name),
        intro,
        // Without an id there is nothing to sign, so point at settings — the
        // user is signed in at this point in the flow anyway.
        ...footerValues({
            label: 'Email preferences',
            url: userId ? unsubscribeUrlFor(userId) : `${SITE_URL}/settings`,
        }),
    });

    const mailOptions = {
        from: `"WOWS" <${FROM_ADDRESS}>`,
        to: email,
        subject: `Welcome to WOWS - your stock market toolkit is ready!`,
        text: 'Thanks for joining WOWS',
        html: htmlTemplate,
    }

    await transporter.sendMail(mailOptions);
}

export const sendNewsSummaryEmail = async (
    { email, date, newsContent, userId }: { email: string; date: string; newsContent: string; userId?: string }
): Promise<void> => {
    const htmlTemplate = fillTemplate(NEWS_SUMMARY_EMAIL_TEMPLATE, {
        date,
        newsContent,
        ...footerValues({
            label: 'Unsubscribe',
            url: userId ? unsubscribeUrlFor(userId) : `${SITE_URL}/settings`,
        }),
    });

    const mailOptions = {
        from: `"WOWS News" <${FROM_ADDRESS}>`,
        to: email,
        subject: `📈 Market News Summary Today - ${date}`,
        text: `Today's market news summary from WOWS`,
        html: htmlTemplate,
    };

    await transporter.sendMail(mailOptions);
};

/**
 * A price alert the user explicitly asked for, so the footer links to alert
 * management rather than the digest opt-out — "unsubscribe" from a
 * notification you set yourself means deleting that alert.
 */
export const sendPriceAlertEmail = async ({
    email,
    symbol,
    company,
    condition,
    threshold,
    price,
}: {
    email: string;
    symbol: string;
    company: string;
    condition: 'above' | 'below';
    threshold: number;
    price: number;
}): Promise<void> => {
    const template =
        condition === 'above' ? STOCK_ALERT_UPPER_EMAIL_TEMPLATE : STOCK_ALERT_LOWER_EMAIL_TEMPLATE;

    const money = (value: number) =>
        `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const htmlTemplate = fillTemplate(template, {
        symbol: escapeHtml(symbol),
        company: escapeHtml(company),
        currentPrice: money(price),
        targetPrice: money(threshold),
        timestamp: new Date().toUTCString(),
        ...footerValues({ label: 'Manage alerts', url: `${SITE_URL}/alerts` }),
    });

    const direction = condition === 'above' ? 'rose above' : 'fell below';

    await transporter.sendMail({
        from: `"WOWS Alerts" <${FROM_ADDRESS}>`,
        to: email,
        subject: `${condition === 'above' ? '📈' : '📉'} ${symbol} ${direction} ${money(threshold)}`,
        text: `${symbol} is trading at ${money(price)}, which ${direction} your alert level of ${money(threshold)}.`,
        html: htmlTemplate,
    });
};
