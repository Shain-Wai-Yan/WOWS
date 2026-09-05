import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { VERIFICATION_EMAIL_TEMPLATE, PASSWORD_RESET_EMAIL_TEMPLATE } from '../lib/email/templates.ts';

function fillTemplate(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce(
        (html, [key, value]) => html.replaceAll(`{{${key}}}`, value),
        template,
    );
}

describe('Auth transactional email templates', () => {
    const commonFooter = {
        unsubscribeLabel: 'Support',
        unsubscribeUrl: 'https://wows.shainwaiyan.com/about',
        dashboardUrl: 'https://wows.shainwaiyan.com',
        year: '2026',
        logoUrl: 'https://wows.shainwaiyan.com/assets/icons/wows-dark-logo.png',
    };

    describe('VERIFICATION_EMAIL_TEMPLATE', () => {
        it('renders recipient name, verification URL in CTA and fallback, and security notice', () => {
            const html = fillTemplate(VERIFICATION_EMAIL_TEMPLATE, {
                name: 'Alex Trader',
                verificationUrl: 'https://wows.shainwaiyan.com/api/auth/verify-email?token=xyz123',
                ...commonFooter,
            });

            // Verify content
            assert.match(html, /Alex Trader/);
            assert.match(html, /Verify your email address/);
            assert.match(html, /Account activation/i);
            assert.match(html, /24 hours/);

            // Verify CTA button href in Outlook VML and HTML anchor
            assert.match(html, /href="https:\/\/wows\.shainwaiyan\.com\/api\/auth\/verify-email\?token=xyz123"/);
            assert.match(html, /v:roundrect[^>]+href="https:\/\/wows\.shainwaiyan\.com\/api\/auth\/verify-email\?token=xyz123"/);

            // Verify branding and styling
            assert.match(html, /#000000/);
            assert.match(html, /WOWS/);
            assert.match(html, /wows-dark-logo\.png/);
        });

        it('leaves no unresolved placeholders in output', () => {
            const html = fillTemplate(VERIFICATION_EMAIL_TEMPLATE, {
                name: 'Alex',
                verificationUrl: 'https://wows.example/verify',
                ...commonFooter,
            });
            const unreplaced = html.match(/\{\{[a-zA-Z0-9_-]+\}\}/g);
            assert.equal(unreplaced, null, `Found unreplaced placeholders: ${unreplaced?.join(', ')}`);
        });
    });

    describe('PASSWORD_RESET_EMAIL_TEMPLATE', () => {
        it('renders recipient name, reset URL in CTA and fallback, and 1-hour expiry callout', () => {
            const html = fillTemplate(PASSWORD_RESET_EMAIL_TEMPLATE, {
                name: 'Sam Investor',
                resetUrl: 'https://wows.shainwaiyan.com/reset-password?token=abc456',
                ...commonFooter,
            });

            // Verify content
            assert.match(html, /Sam Investor/);
            assert.match(html, /Reset your password/);
            assert.match(html, /Security & recovery/);
            assert.match(html, /1 hour/i);
            assert.match(html, /60 minutes/i);

            // Verify CTA button href in Outlook VML and HTML anchor
            assert.match(html, /href="https:\/\/wows\.shainwaiyan\.com\/reset-password\?token=abc456"/);
            assert.match(html, /v:roundrect[^>]+href="https:\/\/wows\.shainwaiyan\.com\/reset-password\?token=abc456"/);

            // Verify branding
            assert.match(html, /#000000/);
            assert.match(html, /WOWS/);
        });

        it('leaves no unresolved placeholders in output', () => {
            const html = fillTemplate(PASSWORD_RESET_EMAIL_TEMPLATE, {
                name: 'Sam',
                resetUrl: 'https://wows.example/reset',
                ...commonFooter,
            });
            const unreplaced = html.match(/\{\{[a-zA-Z0-9_-]+\}\}/g);
            assert.equal(unreplaced, null, `Found unreplaced placeholders: ${unreplaced?.join(', ')}`);
        });
    });
});
