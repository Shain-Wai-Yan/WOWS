const EMAIL_STYLE_BLOCK = `
        @media (prefers-color-scheme: dark) {
            .wows-shell { background-color: #141414 !important; border-color: #30333A !important; }
            .wows-ink { color: #ffffff !important; }
            .wows-ink-soft { color: #9ca3af !important; }
            .wows-ink-faint { color: #6b7280 !important; }
            .wows-panel { background-color: #1c1f26 !important; border-color: #30333A !important; }
        }
        @media only screen and (max-width: 600px) {
            .wows-shell { width: 100% !important; margin: 0 !important; }
            .wows-pad { padding: 24px !important; }
            .wows-pad-head { padding: 22px 24px 0 24px !important; }
            .wows-outer { padding: 20px 10px !important; }
            .wows-text { font-size: 14px !important; line-height: 1.5 !important; }
            .wows-title { font-size: 22px !important; line-height: 1.3 !important; }
            .wows-news-heading { font-size: 16px !important; }
            .wows-cta a { display: block !important; width: 100% !important; box-sizing: border-box !important; }
            .wows-stat { font-size: 26px !important; }
        }`;

function emailShell(title: string, bodyHtml: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="format-detection" content="telephone=no">
    <meta name="x-apple-disable-message-reformatting">
    <title>${title}</title>
    <!--[if mso]>
    <noscript>
        <xml>
            <o:OfficeDocumentSettings>
                <o:AllowPNG/>
                <o:PixelsPerInch>96</o:PixelsPerInch>
            </o:OfficeDocumentSettings>
        </xml>
    </noscript>
    <![endif]-->
    <style type="text/css">${EMAIL_STYLE_BLOCK}
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #050505; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #050505;">
        <tr>
            <td align="center" class="wows-outer" style="padding: 40px 20px;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-shell" style="max-width: 600px; background-color: #141414; border-radius: 12px; border: 1px solid #30333A; overflow: hidden;">
                    <tr>
                        <td style="height: 4px; line-height: 4px; font-size: 0; background: linear-gradient(90deg, #FDD458 0%, #E8BA40 100%);">&nbsp;</td>
                    </tr>
                    <tr>
                        <td align="left" class="wows-pad-head" style="padding: 32px 40px 16px 40px;">
                            <img src="{{logoUrl}}" alt="WOWS" width="36" height="36" style="display: block; border-radius: 8px;">
                        </td>
                    </tr>
${bodyHtml}
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;
}

function emailFooter(message: string): string {
    return `
                    <tr>
                        <td style="padding: 8px 40px 36px 40px;">
                            <p class="wows-ink-faint" style="margin: 0; font-size: 13px; line-height: 1.5; color: #6b7280 !important; text-align: center;">
                                ${message}<br>
                                <a href="{{unsubscribeUrl}}" style="color: #6b7280 !important; text-decoration: underline;">{{unsubscribeLabel}}</a>
                                &nbsp;·&nbsp;
                                <a href="{{dashboardUrl}}" style="color: #6b7280 !important; text-decoration: underline;">wows.shainwaiyan.com</a><br>
                                © {{year}} WOWS
                            </p>
                        </td>
                    </tr>`;
}

export const WELCOME_EMAIL_TEMPLATE = emailShell('Welcome to WOWS', `
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 32px 40px;">
                            <h1 class="wows-ink wows-title" style="margin: 0 0 18px 0; font-size: 26px; font-weight: 700; color: #FDD458; line-height: 1.25;">
                                You're in, {{name}}
                            </h1>

                            {{intro}}

                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px; margin: 0 0 32px 0;">
                                <tr>
                                    <td style="padding: 22px 24px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td width="24" valign="top" style="padding: 0 0 14px 0; font-size: 15px;">⭐</td>
                                                <td valign="top" style="padding: 0 0 14px 10px;">
                                                    <p class="wows-ink-soft wows-text" style="margin: 0; font-size: 15px; line-height: 1.5; color: #CCDADC;">Build a watchlist of the stocks you actually care about</p>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td width="24" valign="top" style="padding: 0 0 14px 0; font-size: 15px;">🔔</td>
                                                <td valign="top" style="padding: 0 0 14px 10px;">
                                                    <p class="wows-ink-soft wows-text" style="margin: 0; font-size: 15px; line-height: 1.5; color: #CCDADC;">Set price and volume alerts so you never miss a move</p>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td width="24" valign="top" style="font-size: 15px;">📊</td>
                                                <td valign="top" style="padding: 0 0 0 10px;">
                                                    <p class="wows-ink-soft wows-text" style="margin: 0; font-size: 15px; line-height: 1.5; color: #CCDADC;">Track trends and market news from a single dashboard</p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>

                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-cta">
                                <tr>
                                    <td align="center">
                                        <a href="{{dashboardUrl}}" style="display: block; width: 100%; box-sizing: border-box; background: linear-gradient(135deg, #FDD458 0%, #E8BA40 100%); color: #000000; text-decoration: none; padding: 16px 32px; border-radius: 8px; font-size: 16px; font-weight: 600; line-height: 1; text-align: center;">
                                            Open my dashboard
                                        </a>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>${emailFooter("You're receiving this because you created a WOWS account.")}`);

export const NEWS_SUMMARY_EMAIL_TEMPLATE = emailShell('Market News Summary', `
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 8px 40px;">
                            <h1 class="wows-ink wows-title" style="margin: 0 0 6px 0; font-size: 24px; font-weight: 700; color: #FDD458; line-height: 1.2;">
                                Today's market summary
                            </h1>
                            <p class="wows-ink-faint wows-text" style="margin: 0 0 24px 0; font-size: 13px; line-height: 1.4; color: #6b7280;">
                                {{date}}
                            </p>

                            {{newsContent}}
                        </td>
                    </tr>${emailFooter('You subscribed to WOWS market news updates.')}`);

function alertHeader({ accent, icon, title }: { accent: string; icon: string; title: string }): string {
    return `
                    <tr>
                        <td class="wows-pad-head" style="padding: 4px 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                <tr>
                                    <td width="40" valign="top">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="36" height="36" style="background-color: ${accent}; border-radius: 8px;">
                                            <tr><td align="center" valign="middle" style="font-size: 18px;">${icon}</td></tr>
                                        </table>
                                    </td>
                                    <td valign="middle" style="padding-left: 12px;">
                                        <p class="wows-ink" style="margin: 0; font-size: 17px; font-weight: 700; color: #ffffff;">${title}</p>
                                        <p class="wows-ink-faint" style="margin: 2px 0 0 0; font-size: 12px; color: #6b7280;">{{timestamp}}</p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

function priceStatCard(priceColor: string): string {
    return `
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px;">
                                <tr>
                                    <td style="padding: 22px 24px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td valign="top">
                                                    <p class="wows-ink" style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff;">{{symbol}}</p>
                                                    <p class="wows-ink-faint" style="margin: 3px 0 0 0; font-size: 13px; color: #6b7280;">{{company}}</p>
                                                </td>
                                                <td align="right" valign="top">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">Price</p>
                                                    <p class="wows-stat" style="margin: 2px 0 0 0; font-size: 26px; font-weight: 700; color: ${priceColor};">{{currentPrice}}</p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

function dashboardButton(label: string): string {
    return `
                    <tr>
                        <td class="wows-pad wows-cta" style="padding: 4px 40px 8px 40px;">
                            <a href="{{dashboardUrl}}" style="display: block; width: 100%; box-sizing: border-box; background-color: #E8BA40; color: #000000; text-decoration: none; padding: 15px 28px; border-radius: 8px; font-size: 15px; font-weight: 600; line-height: 1; text-align: center;">
                                ${label}
                            </a>
                        </td>
                    </tr>`;
}

export const STOCK_ALERT_UPPER_EMAIL_TEMPLATE = emailShell('Price alert: {{symbol}} hit your upper target', `
${alertHeader({ accent: '#065f46', icon: '📈', title: '{{symbol}} crossed your upper target' })}
${priceStatCard('#22c55e')}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px;">
                                <tr>
                                    <td style="padding: 18px 22px;">
                                        <p class="wows-ink-soft wows-text" style="margin: 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">
                                            <strong style="color: #ffffff;">Target:</strong> {{targetPrice}} — the level you asked to be notified at.
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <p class="wows-text" style="margin: 0; font-size: 14px; line-height: 1.55; color: #CCDADC;">
                                Worth a look: is this the point where you take profit, trim the position, or let it run?
                            </p>
                        </td>
                    </tr>
${dashboardButton('Review position')}${emailFooter('You set this price alert yourself — manage or remove it any time.')}`);

export const STOCK_ALERT_LOWER_EMAIL_TEMPLATE = emailShell('Price alert: {{symbol}} hit your lower target', `
${alertHeader({ accent: '#7f1d1d', icon: '📉', title: '{{symbol}} crossed your lower target' })}
${priceStatCard('#ef4444')}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px;">
                                <tr>
                                    <td style="padding: 18px 22px;">
                                        <p class="wows-ink-soft wows-text" style="margin: 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">
                                            <strong style="color: #ffffff;">Target:</strong> {{targetPrice}} — the level you asked to be notified at.
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <p class="wows-text" style="margin: 0; font-size: 14px; line-height: 1.55; color: #CCDADC;">
                                Worth a look: is this a dip worth buying, or a trend you'd rather step back from?
                            </p>
                        </td>
                    </tr>
${dashboardButton('Review position')}${emailFooter('You set this price alert yourself — manage or remove it any time.')}`);

export const VOLUME_ALERT_EMAIL_TEMPLATE = emailShell('Volume alert: {{symbol}}', `
${alertHeader({ accent: '#4c1d95', icon: '📊', title: '{{symbol}} is trading on unusual volume' })}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px;">
                                <tr>
                                    <td style="padding: 22px 24px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td valign="top">
                                                    <p class="wows-ink" style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff;">{{symbol}}</p>
                                                    <p class="wows-ink-faint" style="margin: 3px 0 0 0; font-size: 13px; color: #6b7280;">{{company}}</p>
                                                </td>
                                                <td align="right" valign="top">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">Volume</p>
                                                    <p class="wows-stat" style="margin: 2px 0 0 0; font-size: 26px; font-weight: 700; color: #a78bfa;">{{currentVolume}}M</p>
                                                </td>
                                            </tr>
                                        </table>
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #30333A;">
                                            <tr>
                                                <td>
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">Price</p>
                                                    <p style="margin: 2px 0 0 0; font-size: 16px; font-weight: 600; color: {{priceColor}};">{{currentPrice}} ({{changeDirection}}{{changePercent}}%)</p>
                                                </td>
                                                <td align="right">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">20-day avg volume</p>
                                                    <p style="margin: 2px 0 0 0; font-size: 16px; font-weight: 600; color: #ffffff;">{{averageVolume}}M</p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #1c1f26; border: 1px solid #30333A; border-radius: 10px;">
                                <tr>
                                    <td style="padding: 18px 22px;">
                                        <p class="wows-ink-soft wows-text" style="margin: 0 0 10px 0; font-size: 14px; line-height: 1.5; color: #9ca3af;">
                                            <strong style="color: #ffffff;">Spike:</strong> {{volumeSpike}} above the 20-day average — {{alertMessage}}
                                        </p>
                                        <p class="wows-ink-soft wows-text" style="margin: 0; font-size: 13px; line-height: 1.5; color: #9ca3af;">
                                            💡 Heavy volume usually means news, a large position changing hands, or renewed interest — it's a cue to look closer, not a signal on its own.
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
${dashboardButton('View chart')}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 16px 40px;">
                            <p class="wows-ink-faint" style="margin: 0; font-size: 11px; line-height: 1.5; color: #6b7280; text-align: center;">
                                Informational only, not investment advice. Volume alone doesn't determine direction.
                            </p>
                        </td>
                    </tr>${emailFooter('You set this volume alert yourself — manage or remove it any time.')}`);
