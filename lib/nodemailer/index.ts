import nodemailer from 'nodemailer';
import {
    WELCOME_EMAIL_TEMPLATE,
    NEWS_SUMMARY_EMAIL_TEMPLATE,
    STOCK_ALERT_UPPER_EMAIL_TEMPLATE,
    STOCK_ALERT_LOWER_EMAIL_TEMPLATE,
    VOLUME_ALERT_EMAIL_TEMPLATE,
} from "@/lib/nodemailer/templates";
import { createUnsubscribeToken } from "@/lib/unsubscribe-token";
import { SITE_URL as CANONICAL_SITE_URL } from "@/lib/seo";
import type { AlertCondition } from "@/database/models/alert.model";
// WelcomeEmailData is a global ambient type (see types/global.d.ts)

export const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.NODEMAILER_EMAIL!,
        pass: process.env.NODEMAILER_PASSWORD!,
    }
})

/**
 * Re-exported from `lib/seo` rather than read from a second environment
 * variable. This module used to define its own `SITE_URL` from
 * `NEXT_PUBLIC_BASE_URL`, which made three different names for the same value
 * across the codebase — and four "View Dashboard" buttons in these templates
 * bypassed it entirely for a hardcoded `stock-market-dev.vercel.app`, a
 * deployment that now answers 307. Every one of those emails sent its reader to
 * a redirect.
 */
const SITE_URL = CANONICAL_SITE_URL;

/** Gmail rewrites `From` to the authenticated mailbox anyway, so default to it. */
const FROM_ADDRESS = process.env.NODEMAILER_EMAIL || 'wows@shainwaiyan.com';

/**
 * Served from our own `/public`, not a third-party CDN. The templates used to
 * hotlink a logo from an ImageKit account (`a6fkjou7d`) that predates this
 * project and that we don't control — every outbound email was one asset
 * deletion away from a broken header. `wows-dark-logo.png` is the opaque,
 * black-backed mark from the branding pass, which sits flush against these
 * templates' dark background.
 */
const LOGO_URL = `${SITE_URL}/assets/icons/wows-dark-logo.png`;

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
        logoUrl: LOGO_URL,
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
const money = (value: number) =>
    `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const compactNumber = (value: number) =>
    value.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 });

export const sendPriceAlertEmail = async ({
    email,
    symbol,
    company,
    condition,
    threshold,
    price,
    changePercent,
    volume,
    averageVolume,
}: {
    email: string;
    symbol: string;
    company: string;
    condition: AlertCondition;
    threshold: number;
    price: number;
    changePercent?: number;
    volume?: number;
    averageVolume?: number;
}): Promise<void> => {
    const move = changePercent ?? 0;
    const signedPercent = `${move >= 0 ? '+' : ''}${move.toFixed(2)}%`;
    const common = {
        symbol: escapeHtml(symbol),
        company: escapeHtml(company),
        currentPrice: money(price),
        timestamp: new Date().toUTCString(),
        ...footerValues({ label: 'Manage alerts', url: `${SITE_URL}/alerts` }),
    };

    // ── Volume spike — the template for this has existed unused since the
    //    alerts feature shipped; this is the condition it was written for.
    if (condition === 'volumeSpike') {
        const multiple = averageVolume && averageVolume > 0 && volume ? volume / averageVolume : threshold;
        const alertMessage =
            `${symbol} is trading on unusually heavy volume — ${multiple.toFixed(1)}× its ` +
            `20-day average, past the ${threshold}× level you set.`;

        await transporter.sendMail({
            from: `"WOWS Alerts" <${FROM_ADDRESS}>`,
            to: email,
            subject: `📊 ${symbol} volume spike — ${multiple.toFixed(1)}× average`,
            text: alertMessage,
            html: fillTemplate(VOLUME_ALERT_EMAIL_TEMPLATE, {
                ...common,
                alertMessage: escapeHtml(alertMessage),
                currentVolume: volume != null ? compactNumber(volume) : '—',
                averageVolume: averageVolume != null ? compactNumber(averageVolume) : '—',
                volumeSpike: `${multiple.toFixed(1)}×`,
                changePercent: signedPercent,
                changeDirection: move >= 0 ? '▲' : '▼',
                priceColor: move >= 0 ? '#22c55e' : '#ef4444',
            }),
        });
        return;
    }

    // ── Percent move. Reuses the directional price templates, since "it moved
    //    5% today" is still fundamentally a price story — the target slot
    //    carries the move rather than a dollar level.
    if (condition === 'percentChange') {
        const template = move >= 0 ? STOCK_ALERT_UPPER_EMAIL_TEMPLATE : STOCK_ALERT_LOWER_EMAIL_TEMPLATE;
        const text =
            `${symbol} has moved ${signedPercent} today, past the ${threshold}% swing you asked to hear about. ` +
            `It is trading at ${money(price)}.`;

        await transporter.sendMail({
            from: `"WOWS Alerts" <${FROM_ADDRESS}>`,
            to: email,
            subject: `${move >= 0 ? '📈' : '📉'} ${symbol} moved ${signedPercent} today`,
            text,
            html: fillTemplate(template, { ...common, targetPrice: `${signedPercent} move` }),
        });
        return;
    }

    // ── Price level.
    const template =
        condition === 'above' ? STOCK_ALERT_UPPER_EMAIL_TEMPLATE : STOCK_ALERT_LOWER_EMAIL_TEMPLATE;
    const direction = condition === 'above' ? 'rose above' : 'fell below';

    await transporter.sendMail({
        from: `"WOWS Alerts" <${FROM_ADDRESS}>`,
        to: email,
        subject: `${condition === 'above' ? '📈' : '📉'} ${symbol} ${direction} ${money(threshold)}`,
        text: `${symbol} is trading at ${money(price)}, which ${direction} your alert level of ${money(threshold)}.`,
        html: fillTemplate(template, { ...common, targetPrice: money(threshold) }),
    });
};
