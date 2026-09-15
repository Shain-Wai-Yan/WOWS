import {
    WELCOME_EMAIL_TEMPLATE,
    VERIFICATION_EMAIL_TEMPLATE,
    PASSWORD_RESET_EMAIL_TEMPLATE,
    NEWS_SUMMARY_EMAIL_TEMPLATE,
    STOCK_ALERT_UPPER_EMAIL_TEMPLATE,
    STOCK_ALERT_LOWER_EMAIL_TEMPLATE,
    VOLUME_ALERT_EMAIL_TEMPLATE,
} from "../../lib/email/templates.ts";
import { createUnsubscribeToken } from "../../lib/unsubscribe-token.ts";
import { sanitizeHtml } from "../sanitize-html.ts";
import { SITE_URL as CANONICAL_SITE_URL } from "../../lib/seo.ts";
import type { AlertCondition } from "../../database/models/alert.model.ts";
import { passwordResetEmailKey, sendEmail, verificationEmailKey } from './delivery.ts';

/**
 * Re-exported from `lib/seo` rather than read from a second environment
 * variable. This module used to define its own `SITE_URL` from
 * `NEXT_PUBLIC_BASE_URL`, which made three different names for the same value
 */
const SITE_URL = CANONICAL_SITE_URL;

/**
 * Served from our own `/public`, not a third-party CDN. 
 */
const LOGO_URL = `${SITE_URL}/assets/icons/wows-dark-logo.png`;

/**
 * Fills `{{placeholder}}` slots.
 */
function fillTemplate(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce(
        (html, [key, value]) => html.replaceAll(`{{${key}}}`, value),
        template,
    );
}

/**
 * For values that came from a user rather than from us.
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

export const sendWelcomeEmail = async ({ email, name, intro, userId }: { email: string; name: string; intro: string; userId?: string }) => {
    const htmlTemplate = fillTemplate(WELCOME_EMAIL_TEMPLATE, {
        name: escapeHtml(name),
        intro: sanitizeHtml(intro),
        ...footerValues({
            label: 'Email preferences',
            url: userId ? unsubscribeUrlFor(userId) : `${SITE_URL}/settings`,
        }),
    });

    await sendEmail({
        idempotencyKey: `welcome:${userId ?? `${email}:${createStableContentKey(intro)}`}`,
        stream: 'welcome',
        to: email,
        userId,
        subject: `Welcome to WOWS - your stock market toolkit is ready!`,
        text: 'Thanks for joining WOWS',
        html: htmlTemplate,
        fromLocalPart: 'hello',
    });
}

/** Sends the Better Auth-issued verification link for public account creation. */
export const sendVerificationEmail = async ({
    email,
    name,
    verificationUrl,
}: {
    email: string;
    name: string;
    verificationUrl: string;
}): Promise<void> => {
    const safeName = escapeHtml(name || 'there');
    const safeUrl = escapeHtml(verificationUrl);
    const htmlTemplate = fillTemplate(VERIFICATION_EMAIL_TEMPLATE, {
        name: safeName,
        verificationUrl: safeUrl,
        ...footerValues({
            label: 'Support',
            url: `${SITE_URL}/about`,
        }),
    });

    await sendEmail({
        idempotencyKey: verificationEmailKey(verificationUrl),
        stream: 'verification',
        to: email,
        subject: 'Verify your WOWS email address',
        text: `Hi ${name || 'there'},\n\nVerify your email address to finish creating your WOWS account:\n${verificationUrl}\n\nThis verification link expires in 24 hours. If you did not create this account, you can ignore this email.`,
        html: htmlTemplate,
        fromLocalPart: 'hello',
    });
};

/** Sends Better Auth's one-time password-reset link through the durable queue. */
export const sendPasswordResetEmail = async ({
    email,
    name,
    resetUrl,
}: {
    email: string;
    name: string;
    resetUrl: string;
}): Promise<void> => {
    const safeName = escapeHtml(name || 'there');
    const safeUrl = escapeHtml(resetUrl);
    const htmlTemplate = fillTemplate(PASSWORD_RESET_EMAIL_TEMPLATE, {
        name: safeName,
        resetUrl: safeUrl,
        ...footerValues({
            label: 'Support',
            url: `${SITE_URL}/about`,
        }),
    });

    await sendEmail({
        idempotencyKey: passwordResetEmailKey(resetUrl),
        stream: 'password-reset',
        to: email,
        subject: 'Reset your WOWS password',
        text: `Hi ${name || 'there'},\n\nWe received a request to reset your WOWS password. Reset your password within one hour:\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
        html: htmlTemplate,
        fromLocalPart: 'hello',
    });
};

export const sendNewsSummaryEmail = async (
    { email, date, newsContent, userId }: { email: string; date: string; newsContent: string; userId?: string }
): Promise<void> => {
    const htmlTemplate = fillTemplate(NEWS_SUMMARY_EMAIL_TEMPLATE, {
        date,
        newsContent: sanitizeHtml(newsContent),
        ...footerValues({
            label: 'Unsubscribe',
            url: userId ? unsubscribeUrlFor(userId) : `${SITE_URL}/settings`,
        }),
    });

    await sendEmail({
        idempotencyKey: `digest:${date}:${userId ?? email.toLowerCase()}`,
        stream: 'digest',
        to: email,
        userId,
        subject: `📈 Market News Summary Today - ${date}`,
        text: `Today's market news summary from WOWS`,
        html: htmlTemplate,
        fromLocalPart: 'news',
    });
};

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
    alertId,
    userId,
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
    /** Alert engine id: makes retrying a leased alert exactly-once at email level. */
    alertId?: string;
    userId: string;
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

    if (condition === 'volumeSpike') {
        const multiple = averageVolume && averageVolume > 0 && volume ? volume / averageVolume : threshold;
        const alertMessage =
            `${symbol} is trading on unusually heavy volume — ${multiple.toFixed(1)}× its ` +
            `20-day average, past the ${threshold}× level you set.`;

        await sendAlertEmail({
            idempotencyKey: alertEmailKey({ alertId, email, symbol, condition, threshold, price }),
            to: email,
            userId,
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

    if (condition === 'percentChange') {
        const template = move >= 0 ? STOCK_ALERT_UPPER_EMAIL_TEMPLATE : STOCK_ALERT_LOWER_EMAIL_TEMPLATE;
        const text =
            `${symbol} has moved ${signedPercent} today, past the ${threshold}% swing you asked to hear about. ` +
            `It is trading at ${money(price)}.`;

        await sendAlertEmail({
            idempotencyKey: alertEmailKey({ alertId, email, symbol, condition, threshold, price }),
            to: email,
            userId,
            subject: `${move >= 0 ? '📈' : '📉'} ${symbol} moved ${signedPercent} today`,
            text,
            html: fillTemplate(template, { ...common, targetPrice: `${signedPercent} move` }),
        });
        return;
    }

    const template = condition === 'above' ? STOCK_ALERT_UPPER_EMAIL_TEMPLATE : STOCK_ALERT_LOWER_EMAIL_TEMPLATE;
    const direction = condition === 'above' ? 'rose above' : 'fell below';

    await sendAlertEmail({
        idempotencyKey: alertEmailKey({ alertId, email, symbol, condition, threshold, price }),
        to: email,
        userId,
        subject: `${condition === 'above' ? '📈' : '📉'} ${symbol} ${direction} ${money(threshold)}`,
        text: `${symbol} is trading at ${money(price)}, which ${direction} your alert level of ${money(threshold)}.`,
        html: fillTemplate(template, { ...common, targetPrice: money(threshold) }),
    });
};

function createStableContentKey(value: string): string {
    let hash = 0;
    for (let index = 0; index < value.length; index += 1) hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
    return String(hash >>> 0);
}

function alertEmailKey({
    alertId,
    email,
    symbol,
    condition,
    threshold,
    price,
}: {
    alertId?: string;
    email: string;
    symbol: string;
    condition: AlertCondition;
    threshold: number;
    price: number;
}): string {
    return `alert:${alertId ?? `${email.toLowerCase()}:${symbol}:${condition}:${threshold}:${price}`}`;
}

async function sendAlertEmail(input: { idempotencyKey: string; to: string; userId: string; subject: string; text: string; html: string }): Promise<void> {
    const result = await sendEmail({ ...input, stream: 'alert', fromLocalPart: 'alerts' });
    // The alert engine keeps its existing lease until Resend has accepted the
    // message. A queued record is still durable, but must not mark the alert
    // as notified before delivery is provider-accepted.
    if (result.status !== 'sent' && result.status !== 'delivered') {
        throw new Error(`Alert email is ${result.status}; it remains in the durable outbox`);
    }
}
