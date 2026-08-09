/**
 * WOWS transactional email templates.
 *
 * Table-based layout throughout — email clients don't support flex/grid.
 * Styles are inlined per-element because Gmail strips <style> blocks from
 * the body; the <head> stylesheet below only reaches the clients that honor
 * @media at all (Apple Mail, Outlook.com, the Gmail app). Every button ships
 * a VML fallback, since Outlook desktop's Word rendering engine ignores
 * border-radius and CSS gradients on anchors — without it the CTA collapses
 * to an unstyled blue link on the one client most finance-app recipients
 * still use at a desk.
 *
 * Palette:
 *   ink        #FFFFFF   primary text
 *   ink-soft   #B7C2CC   secondary text (unified — the previous version mixed
 *                        #CCDADC inline with a #9ca3af dark-mode override for
 *                        the same "soft" role)
 *   ink-faint  #6B7280   captions, timestamps, footer legal text
 *   surface    #141414   card background
 *   panel      #1A1D24   nested panel background
 *   border     #2C2F37   hairlines
 *   gold 1/2   #FDD458 / #E8BA40   brand accent, primary CTA
 *   positive   #22C55E   price up
 *   negative   #F04438   price down
 *   volume     #A78BFA   volume alerts
 */

const EMAIL_STYLE_BLOCK = `
        @media only screen and (max-width: 600px) {
            .wows-shell { width: 100% !important; margin: 0 !important; border-radius: 0 !important; }
            .wows-pad { padding-left: 24px !important; padding-right: 24px !important; }
            .wows-pad-head { padding-left: 24px !important; padding-right: 24px !important; }
            .wows-outer { padding: 0 !important; }
            .wows-text { font-size: 14px !important; line-height: 1.55 !important; }
            .wows-title { font-size: 23px !important; line-height: 1.3 !important; }
            .wows-news-heading { font-size: 16px !important; }
            .wows-cta a, .wows-cta td.wows-btn-fallback { display: block !important; width: 100% !important; box-sizing: border-box !important; }
            .wows-stat { font-size: 28px !important; }
            .wows-wordmark { font-size: 15px !important; }
        }`;

/** Brand lockup: the opaque square mark plus the wordmark, spelled out in text so it never depends on alt text rendering. */
function brandHeader(): string {
    return `
                    <tr>
                        <td align="left" class="wows-pad-head" style="padding: 28px 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                <tr>
                                    <td valign="middle" style="padding-right: 10px;">
                                        <img src="{{logoUrl}}" alt="WOWS" width="30" height="30" style="display: block; border-radius: 7px;">
                                    </td>
                                    <td valign="middle">
                                        <span class="wows-wordmark" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 16px; font-weight: 700; letter-spacing: 0.02em; color: #ffffff;">WOWS</span>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

function eyebrow(label: string, color: string = '#B7C2CC'): string {
    return `<p style="margin: 0 0 10px 0; font-size: 11px; font-weight: 700; letter-spacing: 0.09em; text-transform: uppercase; color: ${color};">${label}</p>`;
}

function emailShell(title: string, bodyHtml: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="format-detection" content="telephone=no">
    <meta name="x-apple-disable-message-reformatting">
    <meta name="color-scheme" content="dark">
    <meta name="supported-color-schemes" content="dark">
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
    <style>
        table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    </style>
    <![endif]-->
    <style type="text/css">${EMAIL_STYLE_BLOCK}
    </style>
</head>
<body style="margin: 0; padding: 0; background-color: #050505; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #050505;">
        <tr>
            <td align="center" class="wows-outer" style="padding: 40px 20px;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-shell" style="max-width: 600px; background-color: #141414; border-radius: 14px; border: 1px solid #2C2F37; overflow: hidden;">
                    <tr>
                        <td style="height: 3px; line-height: 3px; font-size: 0; background: linear-gradient(90deg, #FDD458 0%, #E8BA40 100%); mso-line-height-rule: exactly;">&nbsp;</td>
                    </tr>
${brandHeader()}
${bodyHtml}
                </table>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="max-width: 600px; margin-top: 20px;">
                    <tr>
                        <td align="center" style="padding: 0 20px;">
                            <p style="margin: 0; font-size: 11px; line-height: 1.6; color: #4B5058;">
                                WOWS is a product of Shain Studio. This message was sent to you because of activity on your account.
                            </p>
                        </td>
                    </tr>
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
                        <td style="padding: 4px 40px 32px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="border-top: 1px solid #2C2F37;">
                                <tr>
                                    <td style="padding: 20px 0 0 0;">
                                        <p style="margin: 0; font-size: 12.5px; line-height: 1.6; color: #6b7280; text-align: center;">
                                            ${message}<br>
                                            <a href="{{unsubscribeUrl}}" style="color: #9ca3af; text-decoration: underline;">{{unsubscribeLabel}}</a>
                                            &nbsp;·&nbsp;
                                            <a href="{{dashboardUrl}}" style="color: #9ca3af; text-decoration: underline;">wows.shainwaiyan.com</a>
                                            &nbsp;·&nbsp;
                                            © {{year}} WOWS
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

/**
 * Bulletproof CTA: a real anchor for every client that isn't Windows desktop
 * Outlook, and a VML roundrect for the ones that are — Outlook's renderer
 * (Word, not a browser engine) drops border-radius and linear-gradient on
 * `<a>` entirely, leaving a plain blue underlined link if there's no fallback.
 */
function ctaButton({
    label,
    gradient = true,
    solidColor = '#E8BA40',
}: {
    label: string;
    gradient?: boolean;
    solidColor?: string;
}): string {
    const background = gradient
        ? 'background: linear-gradient(135deg, #FDD458 0%, #E8BA40 100%);'
        : `background-color: ${solidColor};`;
    const vmlFill = gradient
        ? `<v:fill type="gradient" color="#FDD458" color2="#E8BA40" angle="135" />`
        : `<v:fill type="tile" color="${solidColor}" />`;

    return `
                    <tr>
                        <td class="wows-pad wows-cta" style="padding: 4px 40px 8px 40px;">
                            <!--[if mso]>
                            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="{{dashboardUrl}}" style="height:52px;v-text-anchor:middle;width:520px;" arcsize="15%" strokecolor="${gradient ? '#E8BA40' : solidColor}" fillcolor="${gradient ? '#FDD458' : solidColor}">
                            ${vmlFill}
                            <w:anchorlock/>
                            <center style="color:#000000;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${label}</center>
                            </v:roundrect>
                            <![endif]-->
                            <!--[if !mso]><!-->
                            <a href="{{dashboardUrl}}" style="display: block; width: 100%; box-sizing: border-box; ${background} color: #000000; text-decoration: none; padding: 16px 32px; border-radius: 9px; font-size: 16px; font-weight: 700; line-height: 1; text-align: center;">
                                ${label}
                            </a>
                            <!--<![endif]-->
                        </td>
                    </tr>`;
}

export const WELCOME_EMAIL_TEMPLATE = emailShell('Welcome to WOWS', `
                    <tr>
                        <td class="wows-pad" style="padding: 4px 40px 32px 40px;">
                            ${eyebrow('Welcome', '#FDD458')}
                            <h1 class="wows-ink wows-title" style="margin: 0 0 18px 0; font-size: 28px; font-weight: 800; letter-spacing: -0.01em; color: #ffffff; line-height: 1.22;">
                                You're in, {{name}}
                            </h1>

                            {{intro}}

                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #1A1D24; border: 1px solid #2C2F37; border-radius: 12px; margin: 0 0 28px 0;">
                                <tr>
                                    <td style="padding: 6px 24px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td width="34" valign="top" style="padding: 16px 0;">
                                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="28" height="28" style="background-color: #241D0F; border-radius: 7px;">
                                                        <tr><td align="center" valign="middle" style="font-size: 14px;">⭐</td></tr>
                                                    </table>
                                                </td>
                                                <td valign="middle" style="padding: 16px 0 16px 12px; border-bottom: 1px solid #2C2F37;">
                                                    <p class="wows-text" style="margin: 0; font-size: 14.5px; line-height: 1.5; color: #B7C2CC;">Build a watchlist of the stocks you actually care about</p>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td width="34" valign="top" style="padding: 16px 0;">
                                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="28" height="28" style="background-color: #1B2A22; border-radius: 7px;">
                                                        <tr><td align="center" valign="middle" style="font-size: 14px;">🔔</td></tr>
                                                    </table>
                                                </td>
                                                <td valign="middle" style="padding: 16px 0 16px 12px; border-bottom: 1px solid #2C2F37;">
                                                    <p class="wows-text" style="margin: 0; font-size: 14.5px; line-height: 1.5; color: #B7C2CC;">Set price and volume alerts so you never miss a move</p>
                                                </td>
                                            </tr>
                                            <tr>
                                                <td width="34" valign="top" style="padding: 16px 0;">
                                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="28" height="28" style="background-color: #201B2E; border-radius: 7px;">
                                                        <tr><td align="center" valign="middle" style="font-size: 14px;">📊</td></tr>
                                                    </table>
                                                </td>
                                                <td valign="middle" style="padding: 16px 0 16px 12px;">
                                                    <p class="wows-text" style="margin: 0; font-size: 14.5px; line-height: 1.5; color: #B7C2CC;">Track trends and market news from a single dashboard</p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
${ctaButton({ label: 'Open my dashboard' })}
                    <tr><td style="padding: 4px 40px 28px 40px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${emailFooter("You're receiving this because you created a WOWS account.")}`);

export const NEWS_SUMMARY_EMAIL_TEMPLATE = emailShell('Market News Summary', `
                    <tr>
                        <td class="wows-pad" style="padding: 4px 40px 8px 40px;">
                            ${eyebrow('Daily digest', '#FDD458')}
                            <h1 class="wows-ink wows-title" style="margin: 0 0 4px 0; font-size: 25px; font-weight: 800; letter-spacing: -0.01em; color: #ffffff; line-height: 1.2;">
                                Today's market summary
                            </h1>
                            <p class="wows-ink-faint wows-text" style="margin: 0 0 26px 0; font-size: 13px; line-height: 1.4; color: #6b7280;">
                                {{date}}
                            </p>

                            {{newsContent}}
                        </td>
                    </tr>${emailFooter('You subscribed to WOWS market news updates.')}`);

function alertHeader({
    kicker,
    accentBg,
    icon,
    title,
}: {
    kicker: string;
    accentBg: string;
    icon: string;
    title: string;
}): string {
    return `
                    <tr>
                        <td class="wows-pad-head" style="padding: 2px 40px 22px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                <tr>
                                    <td width="46" valign="top">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="42" height="42" style="background-color: ${accentBg}; border-radius: 10px;">
                                            <tr><td align="center" valign="middle" style="font-size: 19px;">${icon}</td></tr>
                                        </table>
                                    </td>
                                    <td valign="middle" style="padding-left: 12px;">
                                        ${eyebrow(kicker)}
                                        <p class="wows-ink" style="margin: -6px 0 0 0; font-size: 18px; font-weight: 700; color: #ffffff; line-height: 1.3;">${title}</p>
                                        <p style="margin: 4px 0 0 0; font-size: 11.5px; color: #6b7280;">{{timestamp}}</p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

/** Left accent bar via a dedicated table column — border-left on a table cell is unreliable in Outlook, a colored `<td>` is not. */
function priceStatCard({
    accentColor,
    priceColor,
    deltaBadge = '',
}: {
    accentColor: string;
    priceColor: string;
    deltaBadge?: string;
}): string {
    return `
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #1A1D24; border: 1px solid #2C2F37; border-radius: 12px;">
                                <tr>
                                    <td width="4" style="background-color: ${accentColor}; border-radius: 12px 0 0 12px; font-size: 0; line-height: 0;">&nbsp;</td>
                                    <td style="padding: 20px 22px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td valign="top">
                                                    <p class="wows-ink" style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff;">{{symbol}}</p>
                                                    <p class="wows-ink-faint" style="margin: 3px 0 0 0; font-size: 13px; color: #6b7280;">{{company}}</p>
                                                </td>
                                                <td align="right" valign="top">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">Price</p>
                                                    <p class="wows-stat" style="margin: 2px 0 0 0; font-size: 27px; font-weight: 800; letter-spacing: -0.01em; color: ${priceColor};">{{currentPrice}}</p>
                                                    ${deltaBadge}
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

function insightPanel(bodyHtml: string): string {
    return `
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #1A1D24; border: 1px solid #2C2F37; border-radius: 12px;">
                                <tr>
                                    <td style="padding: 18px 22px;">
                                        ${bodyHtml}
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

export const STOCK_ALERT_UPPER_EMAIL_TEMPLATE = emailShell('Price alert: {{symbol}} hit your upper target', `
${alertHeader({ kicker: 'Price alert', accentBg: '#123625', icon: '▲', title: '{{symbol}} crossed your upper target' })}
${priceStatCard({ accentColor: '#22C55E', priceColor: '#22C55E' })}
${insightPanel(`
                                        <p class="wows-text" style="margin: 0; font-size: 14px; line-height: 1.5; color: #B7C2CC;">
                                            <strong style="color: #ffffff;">Target</strong>&nbsp; {{targetPrice}} — the level you asked to be notified at.
                                        </p>`)}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <p class="wows-text" style="margin: 0; font-size: 14px; line-height: 1.55; color: #B7C2CC;">
                                Worth a look: is this the point where you take profit, trim the position, or let it run?
                            </p>
                        </td>
                    </tr>
${ctaButton({ label: 'Review position', gradient: false, solidColor: '#E8BA40' })}
                    <tr><td style="padding: 4px 40px 16px 40px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${emailFooter('You set this price alert yourself — manage or remove it any time.')}`);

export const STOCK_ALERT_LOWER_EMAIL_TEMPLATE = emailShell('Price alert: {{symbol}} hit your lower target', `
${alertHeader({ kicker: 'Price alert', accentBg: '#3A1518', icon: '▼', title: '{{symbol}} crossed your lower target' })}
${priceStatCard({ accentColor: '#F04438', priceColor: '#F04438' })}
${insightPanel(`
                                        <p class="wows-text" style="margin: 0; font-size: 14px; line-height: 1.5; color: #B7C2CC;">
                                            <strong style="color: #ffffff;">Target</strong>&nbsp; {{targetPrice}} — the level you asked to be notified at.
                                        </p>`)}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <p class="wows-text" style="margin: 0; font-size: 14px; line-height: 1.55; color: #B7C2CC;">
                                Worth a look: is this a dip worth buying, or a trend you'd rather step back from?
                            </p>
                        </td>
                    </tr>
${ctaButton({ label: 'Review position', gradient: false, solidColor: '#E8BA40' })}
                    <tr><td style="padding: 4px 40px 16px 40px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${emailFooter('You set this price alert yourself — manage or remove it any time.')}`);

export const VOLUME_ALERT_EMAIL_TEMPLATE = emailShell('Volume alert: {{symbol}}', `
${alertHeader({ kicker: 'Volume alert', accentBg: '#281B3D', icon: '📊', title: '{{symbol}} is trading on unusual volume' })}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 20px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #1A1D24; border: 1px solid #2C2F37; border-radius: 12px;">
                                <tr>
                                    <td width="4" style="background-color: #A78BFA; border-radius: 12px 0 0 12px; font-size: 0; line-height: 0;">&nbsp;</td>
                                    <td style="padding: 20px 22px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td valign="top">
                                                    <p class="wows-ink" style="margin: 0; font-size: 20px; font-weight: 700; color: #ffffff;">{{symbol}}</p>
                                                    <p class="wows-ink-faint" style="margin: 3px 0 0 0; font-size: 13px; color: #6b7280;">{{company}}</p>
                                                </td>
                                                <td align="right" valign="top">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">Volume</p>
                                                    <p class="wows-stat" style="margin: 2px 0 0 0; font-size: 27px; font-weight: 800; letter-spacing: -0.01em; color: #A78BFA;">{{currentVolume}}</p>
                                                </td>
                                            </tr>
                                        </table>
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #2C2F37;">
                                            <tr>
                                                <td>
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">Price</p>
                                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top: 3px;">
                                                        <tr>
                                                            <td style="font-size: 16px; font-weight: 700; color: {{priceColor}};">{{currentPrice}}</td>
                                                            <td style="padding-left: 6px; font-size: 12px; font-weight: 700; color: {{priceColor}};">{{changeDirection}} {{changePercent}}%</td>
                                                        </tr>
                                                    </table>
                                                </td>
                                                <td align="right">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #6b7280;">20-day avg volume</p>
                                                    <p style="margin: 3px 0 0 0; font-size: 16px; font-weight: 700; color: #ffffff;">{{averageVolume}}</p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
${insightPanel(`
                                        <p class="wows-text" style="margin: 0 0 10px 0; font-size: 14px; line-height: 1.5; color: #B7C2CC;">
                                            <strong style="color: #ffffff;">Spike</strong>&nbsp; {{volumeSpike}} above the 20-day average — {{alertMessage}}
                                        </p>
                                        <p style="margin: 0; font-size: 12.5px; line-height: 1.5; color: #9ca3af;">
                                            💡 Heavy volume usually means news, a large position changing hands, or renewed interest — it's a cue to look closer, not a signal on its own.
                                        </p>`)}
${ctaButton({ label: 'View chart', gradient: false, solidColor: '#E8BA40' })}
                    <tr>
                        <td class="wows-pad" style="padding: 8px 40px 16px 40px;">
                            <p style="margin: 0; font-size: 11px; line-height: 1.5; color: #6b7280; text-align: center;">
                                Informational only, not investment advice. Volume alone doesn't determine direction.
                            </p>
                        </td>
                    </tr>${emailFooter('You set this volume alert yourself — manage or remove it any time.')}`);
