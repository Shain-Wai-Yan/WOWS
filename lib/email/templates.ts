/**
 * WOWS transactional email templates.
 *
 * Table-based layout throughout — email clients don't support flex/grid.
 * Styles are inlined per-element because Gmail strips <style> blocks from
 * the body; the <head> stylesheet below only reaches the clients that honor
 * @media at all (Apple Mail, Outlook.com, the Gmail app). Every button ships
 * a VML fallback, since Outlook desktop's Word rendering engine ignores
 * border-radius and CSS gradients on anchors.
 *
 * Palette:
 *   ink        #FFFFFF   primary text
 *   ink-soft   #D1D5DB   secondary text
 *   ink-faint  #9CA3AF   captions, timestamps, footer legal text
 *   background #000000   seamless black background (no "box" look)
 *   panel      #111111   nested panel background
 *   border     #222222   hairlines
 *   gold 1/2   #FFD94A / #D4A017   brand accent, primary CTA
 *   positive   #16C784   price up
 *   negative   #EA3943   price down
 *   volume     #9B72F5   volume alerts
 */

const EMAIL_STYLE_BLOCK = `
        table { border-collapse: collapse !important; }
        body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
        /* Pin colors against clients (Gmail app, Outlook.com) that auto-invert or
           re-tint text when they detect their own "dark mode" on top of ours. Our
           design is dark by default, so these are re-assertions, not overrides. */
        [data-ogsc] .wows-ink, [data-ogsb] .wows-ink { color: #ffffff !important; }
        [data-ogsc] .wows-ink-faint, [data-ogsb] .wows-ink-faint { color: #9CA3AF !important; }
        [data-ogsc] .wows-panel, [data-ogsb] .wows-panel { background-color: #111111 !important; }
        .wows-ink { color: #ffffff; }
        .wows-ink-faint { color: #9CA3AF; }

        @media only screen and (max-width: 600px) {
            .wows-shell { width: 100% !important; margin: 0 !important; border-radius: 0 !important; border: none !important; }
            .wows-pad { padding-left: 24px !important; padding-right: 24px !important; }
            .wows-pad-head { padding-left: 24px !important; padding-right: 24px !important; }
            .wows-outer { padding: 0 !important; }
            .wows-text { font-size: 15px !important; line-height: 1.6 !important; }
            .wows-title { font-size: 27px !important; line-height: 1.2 !important; }
            .wows-news-heading { font-size: 17px !important; }
            .wows-cta a, .wows-cta td.wows-btn-fallback { display: block !important; width: 100% !important; box-sizing: border-box !important; }
            .wows-stat { font-size: 30px !important; }
        }

        /* Small phones (iPhone SE, older Android) get a second, tighter pass so
           the layout keeps breathing room instead of just clipping at 600px. */
        @media only screen and (max-width: 400px) {
            .wows-pad { padding-left: 18px !important; padding-right: 18px !important; }
            .wows-pad-head { padding-left: 18px !important; padding-right: 18px !important; }
            .wows-title { font-size: 24px !important; }
            .wows-stat { font-size: 26px !important; }
            .wows-text { font-size: 14.5px !important; }
        }`;

/** Hidden inbox-preview text ("preheader"). Sits right after <body> and never
 *  renders visually, but is what shows next to the subject line in the inbox
 *  list — without it, clients fall back to grabbing the first visible text
 *  in the body (usually the logo alt text), which looks unpolished. The
 *  trailing figure-space run pads the hidden block so clients don't pull in
 *  trailing body copy after the intended preview text runs out. */
function preheaderText(text: string): string {
    if (!text) return '';
    return `
    <div style="display: none; font-size: 1px; line-height: 1px; max-height: 0; max-width: 0; opacity: 0; overflow: hidden; mso-hide: all;">
        ${text}${'&#8199;'.repeat(60)}
    </div>`;
}

/** Brand lockup: centered logo on a seamless background */
function brandHeader(): string {
    return `
                    <tr>
                        <td align="center" class="wows-pad-head" style="padding: 40px 40px 32px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
                                <tr>
                                    <td align="center">
                                        <img src="{{logoUrl}}" alt="WOWS" width="46" height="46" style="display: block; border-radius: 10px; box-shadow: 0 0 15px rgba(255, 217, 74, 0.15);">
                                    </td>
                                </tr>
                                <tr>
                                    <td align="center" style="padding-top: 12px;">
                                        <span class="wows-wordmark" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; font-size: 18px; font-weight: 800; letter-spacing: 0.12em; color: #ffffff; text-transform: uppercase;">WOWS</span>
                                    </td>
                                </tr>
                                <tr>
                                    <td align="center" style="padding-top: 16px;">
                                        <div style="width: 4px; height: 4px; border-radius: 50%; background-color: #FFD94A;"></div>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

/** 
 * Hero image strip: full width of the container, height: auto to avoid cropping.
 */
function heroImageStrip(imageUrl: string): string {
    if (!imageUrl) return '';
    return `
                    <tr>
                        <td style="padding: 0; font-size: 0; line-height: 0;">
                            <img src="${imageUrl}" alt="" role="presentation" width="720" style="display: block; width: 100%; max-width: 720px; height: auto; border: none;" />
                        </td>
                    </tr>`;
}

function eyebrow(label: string, color: string = '#9CA3AF'): string {
    return `<p style="margin: 0 0 10px 0; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: ${color};">${label}</p>`;
}

function emailShell(title: string, bodyHtml: string, heroImageUrl?: string, preheader?: string): string {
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
<body style="margin: 0; padding: 0; background-color: #000000; font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased;" bgcolor="#000000">
${preheaderText(preheader || '')}
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color: #000000;" bgcolor="#000000">
        <tr>
            <td align="center" class="wows-outer" style="padding: 20px 0;">
                <!--[if mso]>
                <table role="presentation" width="720" cellspacing="0" cellpadding="0" border="0" align="center">
                <tr>
                <td>
                <![endif]-->
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-shell" style="max-width: 720px; margin: 0 auto;">
                    <tr>
                        <!--[if mso]>
                        <td height="4" style="height: 4px; line-height: 4px; font-size: 0; background-color: #D4A017; mso-line-height-rule: exactly;">&nbsp;</td>
                        <![endif]-->
                        <!--[if !mso]><!-->
                        <td style="height: 4px; line-height: 4px; font-size: 0; background: linear-gradient(90deg, #FFD94A 0%, #D4A017 100%); mso-line-height-rule: exactly;">&nbsp;</td>
                        <!--<![endif]-->
                    </tr>
${brandHeader()}
${heroImageUrl ? heroImageStrip(heroImageUrl) : ''}
${bodyHtml}
                </table>
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="max-width: 720px; margin: 24px auto 0 auto;">
                    <tr>
                        <td align="center" class="wows-pad" style="padding: 0 20px;">
                            <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #4B5058;">
                                WOWS is a product of Shain Studio. This message was sent to you because of activity on your account.
                            </p>
                        </td>
                    </tr>
                </table>
                <!--[if mso]>
                </td>
                </tr>
                </table>
                <![endif]-->
            </td>
        </tr>
    </table>
</body>
</html>`;
}

function emailFooter(message: string, hideFooterImage: boolean = false): string {
    const footerImage = hideFooterImage ? '' : `
                    <tr>
                        <td style="padding: 0; font-size: 0; line-height: 0;">
                            <img src="{{dashboardUrl}}/assets/images/footer-bull-bear.webp" alt="" role="presentation" width="720" style="display: block; width: 100%; max-width: 720px; height: auto; opacity: 0.8; border: none;" />
                        </td>
                    </tr>`;

    return `
${footerImage}
                    <tr>
                        <td class="wows-pad" style="padding: 32px 40px 32px 40px; border-top: 1px solid #1A1A1A;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                <tr>
                                    <td align="center">
                                        <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #6b7280; text-align: center;">
                                            ${message}<br><br>
                                            <a href="{{unsubscribeUrl}}" style="color: #9ca3af; text-decoration: underline; text-underline-offset: 3px;">{{unsubscribeLabel}}</a>
                                            &nbsp;&nbsp;·&nbsp;&nbsp;
                                            <a href="{{dashboardUrl}}" style="color: #9ca3af; text-decoration: none;">wows.shainwaiyan.com</a>
                                            &nbsp;&nbsp;·&nbsp;&nbsp;
                                            © {{year}} WOWS
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

function ctaButton({
    label,
    url = '{{dashboardUrl}}',
    gradient = true,
    solidColor = '#D4A017',
}: {
    label: string;
    url?: string;
    gradient?: boolean;
    solidColor?: string;
}): string {
    const background = gradient
        ? 'background: linear-gradient(135deg, #FFD94A 0%, #D4A017 100%);'
        : `background-color: ${solidColor};`;
    const vmlFill = gradient
        ? `<v:fill type="gradient" color="#FFD94A" color2="#D4A017" angle="135" />`
        : `<v:fill type="tile" color="${solidColor}" />`;

    return `
                    <tr>
                        <td class="wows-pad wows-cta" style="padding: 12px 40px 32px 40px;">
                            <!--[if mso]>
                            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${url}" style="height:54px;v-text-anchor:middle;width:640px;" arcsize="12%" strokecolor="${gradient ? '#D4A017' : solidColor}" fillcolor="${gradient ? '#FFD94A' : solidColor}">
                            ${vmlFill}
                            <w:anchorlock/>
                            <center style="color:#000000;font-family:Arial,sans-serif;font-size:16px;font-weight:bold;">${label}</center>
                            </v:roundrect>
                            <![endif]-->
                            <!--[if !mso]><!-->
                            <a href="${url}" style="display: block; width: 100%; box-sizing: border-box; ${background} color: #000000; text-decoration: none; padding: 18px 32px; border-radius: 12px; font-size: 16px; font-weight: 700; line-height: 1; text-align: center; box-shadow: 0 4px 14px rgba(212, 160, 23, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.4); border: 1px solid #D4A017;">
                                ${label}
                            </a>
                            <!--<![endif]-->
                        </td>
                    </tr>`;
}

function featureCard(icon: string, text: string, tintColor: string): string {
    return `
                                            <tr>
                                                <td style="padding: 8px 0;">
                                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #111111; border: 1px solid #222222; border-radius: 12px; overflow: hidden;">
                                                        <tr>
                                                            <td width="4" style="background-color: ${tintColor}; font-size: 0; line-height: 0;">&nbsp;</td>
                                                            <td width="48" align="center" valign="middle" style="padding: 16px 0 16px 16px;">
                                                                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="36" height="36" style="background-color: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.05); border-radius: 9px;">
                                                                    <tr><td align="center" valign="middle" style="font-size: 16px;">${icon}</td></tr>
                                                                </table>
                                                            </td>
                                                            <td valign="middle" style="padding: 16px 20px 16px 16px;">
                                                                <p class="wows-text" style="margin: 0; font-size: 15px; line-height: 1.5; color: #D1D5DB;">${text}</p>
                                                            </td>
                                                        </tr>
                                                    </table>
                                                </td>
                                            </tr>`;
}

export const WELCOME_EMAIL_TEMPLATE = emailShell('Welcome to WOWS', `
                    <tr>
                        <td class="wows-pad" style="padding: 40px 40px 16px 40px;">
                            ${eyebrow('Welcome', '#FFD94A')}
                            <h1 class="wows-ink wows-title" style="margin: 0 0 18px 0; font-size: 32px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff; line-height: 1.15;">
                                You're in, {{name}}
                            </h1>

                            <div style="margin-bottom: 24px; font-size: 16px; line-height: 1.6; color: #D1D5DB;">
                                {{intro}}
                            </div>

                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 16px 0;">
                                ${featureCard('⭐', 'Build a watchlist of the stocks you actually care about', '#FFD94A')}
                                ${featureCard('🔔', 'Set price and volume alerts so you never miss a move', '#16C784')}
                                ${featureCard('📊', 'Track trends and market news from a single dashboard', '#9B72F5')}
                            </table>
                        </td>
                    </tr>
${ctaButton({ label: 'Open my dashboard' })}
                    <tr><td class="wows-pad" style="padding: 0 40px 16px 40px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${emailFooter("You're receiving this because you created a WOWS account.", true)}`, '{{dashboardUrl}}/assets/images/footer-bull-bear.webp', "You're in, {{name}} — here's how to get the most out of WOWS.");

export const NEWS_SUMMARY_EMAIL_TEMPLATE = emailShell('Market News Summary', `
                    <tr>
                        <td class="wows-pad" style="padding: 40px 40px 24px 40px;">
                            ${eyebrow('Daily digest', '#FFD94A')}
                            <h1 class="wows-ink wows-title" style="margin: 0 0 8px 0; font-size: 32px; font-weight: 800; letter-spacing: -0.01em; color: #ffffff; line-height: 1.2;">
                                Today's market summary
                            </h1>
                            <p class="wows-ink-faint wows-text" style="margin: 0 0 32px 0; font-size: 14px; font-weight: 600; line-height: 1.4; color: #9CA3AF;">
                                {{date}}
                            </p>

                            <div style="color: #D1D5DB;">
                                {{newsContent}}
                            </div>
                        </td>
                    </tr>${emailFooter('You subscribed to WOWS market news updates.', false)}`, '{{dashboardUrl}}/assets/images/footer-light.webp', 'Your market summary for {{date}}.');

export const VERIFICATION_EMAIL_TEMPLATE = emailShell('Verify your email address', `
                    <tr>
                        <td class="wows-pad" style="padding: 40px 40px 20px 40px;">
                            ${eyebrow('Account activation', '#FFD94A')}
                            <h1 class="wows-ink wows-title" style="margin: 0 0 16px 0; font-size: 30px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff; line-height: 1.2;">
                                Verify your email address
                            </h1>
                            <p class="wows-text" style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                Hi {{name}}, welcome to WOWS! Confirm your email address below to activate your account and start tracking the market.
                            </p>
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin: 0 0 12px 0;">
                                ${featureCard('📈', 'Track real-time stock quotes, volume, and multi-asset charts', '#FFD94A')}
                                ${featureCard('🤖', 'Generate instant AI analyst market breakdowns and insights', '#16C784')}
                                ${featureCard('⚡', 'Configure custom price swings and unusual volume alerts', '#9B72F5')}
                            </table>
                        </td>
                    </tr>
${ctaButton({ label: 'Verify email address', url: '{{verificationUrl}}' })}
                    <tr>
                        <td class="wows-pad" style="padding: 8px 40px 28px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #111111; border: 1px solid #222222; border-radius: 12px;">
                                <tr>
                                    <td style="padding: 18px 20px;">
                                        <p style="margin: 0 0 8px 0; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #9CA3AF;">
                                            Security notice
                                        </p>
                                        <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.5; color: #6B7280;">
                                            This verification link expires in 24 hours. If you did not create a WOWS account, you can safely ignore this email.
                                        </p>
                                        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #4B5563; word-break: break-all;">
                                            Button not working? Paste this link into your browser:<br>
                                            <a href="{{verificationUrl}}" style="color: #FFD94A; text-decoration: underline;">{{verificationUrl}}</a>
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
${emailFooter("You're receiving this because an account was registered with this email address.", true)}`, '{{dashboardUrl}}/assets/images/footer-bull-bear.webp', 'Verify your email address to complete your WOWS account registration.');

export const PASSWORD_RESET_EMAIL_TEMPLATE = emailShell('Reset your WOWS password', `
                    <tr>
                        <td class="wows-pad" style="padding: 40px 40px 20px 40px;">
                            ${eyebrow('Security & recovery', '#FFD94A')}
                            <h1 class="wows-ink wows-title" style="margin: 0 0 16px 0; font-size: 30px; font-weight: 800; letter-spacing: -0.02em; color: #ffffff; line-height: 1.2;">
                                Reset your password
                            </h1>
                            <p class="wows-text" style="margin: 0 0 20px 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                Hi {{name}}, we received a request to reset your password for WOWS. Click the button below to choose a new password.
                            </p>
                        </td>
                    </tr>
${ctaButton({ label: 'Reset password', url: '{{resetUrl}}' })}
                    <tr>
                        <td class="wows-pad" style="padding: 8px 40px 28px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #111111; border: 1px solid #2B2111; border-radius: 12px;">
                                <tr>
                                    <td style="padding: 18px 20px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td width="24" valign="top" style="font-size: 14px; line-height: 1;">⏱️</td>
                                                <td style="padding-left: 8px;">
                                                    <p style="margin: 0 0 4px 0; font-size: 13px; font-weight: 700; color: #F59E0B;">
                                                        One-time link expires in 1 hour
                                                    </p>
                                                    <p style="margin: 0; font-size: 13px; line-height: 1.5; color: #9CA3AF;">
                                                        For your protection, this single-use password reset link is valid for 60 minutes.
                                                    </p>
                                                </td>
                                            </tr>
                                        </table>
                                        <div style="height: 1px; background-color: #222222; margin: 14px 0;"></div>
                                        <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.5; color: #6B7280;">
                                            If you did not request a password reset, you can safely disregard this email — your password will remain unchanged and your account is secure.
                                        </p>
                                        <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #4B5563; word-break: break-all;">
                                            Button not working? Paste this link into your browser:<br>
                                            <a href="{{resetUrl}}" style="color: #FFD94A; text-decoration: underline;">{{resetUrl}}</a>
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
${emailFooter("You're receiving this because a password reset was requested for your account.", true)}`, '{{dashboardUrl}}/assets/images/footer-bull-bear.webp', 'Reset your WOWS password within one hour.');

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
                        <td class="wows-pad-head" style="padding: 40px 40px 32px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                <tr>
                                    <td width="52" valign="top">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="48" height="48" style="background-color: ${accentBg}; border-radius: 12px; border: 1px solid rgba(255,255,255,0.05);">
                                            <tr><td align="center" valign="middle" style="font-size: 22px;">${icon}</td></tr>
                                        </table>
                                    </td>
                                    <td valign="middle" style="padding-left: 16px;">
                                        ${eyebrow(kicker, '#9CA3AF')}
                                        <p class="wows-ink" style="margin: -4px 0 0 0; font-size: 20px; font-weight: 800; color: #ffffff; line-height: 1.3; letter-spacing: -0.01em;">${title}</p>
                                        <p class="wows-ink-faint" style="margin: 6px 0 0 0; font-size: 13px; font-weight: 500; color: #9CA3AF;">{{timestamp}}</p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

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
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #111111; border: 1px solid #222222; border-radius: 14px;">
                                <tr>
                                    <td width="4" style="background-color: ${accentColor}; border-radius: 14px 0 0 14px; font-size: 0; line-height: 0;">&nbsp;</td>
                                    <td style="padding: 24px 28px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td valign="top">
                                                    <p class="wows-ink" style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; letter-spacing: -0.01em;">{{symbol}}</p>
                                                    <p class="wows-ink-faint" style="margin: 4px 0 0 0; font-size: 14px; font-weight: 500; color: #9CA3AF;">{{company}}</p>
                                                </td>
                                                <td align="right" valign="top">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #9CA3AF;">Price</p>
                                                    <p class="wows-stat" style="margin: 4px 0 0 0; font-size: 32px; font-weight: 800; letter-spacing: -0.02em; color: ${priceColor};">{{currentPrice}}</p>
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
                        <td class="wows-pad" style="padding: 0 40px 28px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #111111; border: 1px solid #222222; border-radius: 14px;">
                                <tr>
                                    <td style="padding: 20px 24px;">
                                        ${bodyHtml}
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>`;
}

export const STOCK_ALERT_UPPER_EMAIL_TEMPLATE = emailShell('Price alert: {{symbol}} hit your upper target', `
${alertHeader({ kicker: 'Price alert', accentBg: '#122D22', icon: '▲', title: '{{symbol}} crossed your upper target' })}
${priceStatCard({ accentColor: '#16C784', priceColor: '#16C784' })}
${insightPanel(`
                                        <p class="wows-text" style="margin: 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                            <strong style="color: #ffffff; font-weight: 700;">Target</strong>&nbsp; {{targetPrice}} — the level you asked to be notified at.
                                        </p>`)}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <p class="wows-text" style="margin: 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                Worth a look: is this the point where you take profit, trim the position, or let it run?
                            </p>
                        </td>
                    </tr>
${ctaButton({ label: 'Review position', gradient: false, solidColor: '#D4A017' })}
                    <tr><td class="wows-pad" style="padding: 0 40px 16px 40px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${emailFooter('You set this price alert yourself — manage or remove it any time.', true)}`, '{{dashboardUrl}}/assets/images/landing-hero-dark.webp', '{{symbol}} just crossed your upper price target of {{targetPrice}}.');

export const STOCK_ALERT_LOWER_EMAIL_TEMPLATE = emailShell('Price alert: {{symbol}} hit your lower target', `
${alertHeader({ kicker: 'Price alert', accentBg: '#3A1518', icon: '▼', title: '{{symbol}} crossed your lower target' })}
${priceStatCard({ accentColor: '#EA3943', priceColor: '#EA3943' })}
${insightPanel(`
                                        <p class="wows-text" style="margin: 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                            <strong style="color: #ffffff; font-weight: 700;">Target</strong>&nbsp; {{targetPrice}} — the level you asked to be notified at.
                                        </p>`)}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <p class="wows-text" style="margin: 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                Worth a look: is this a dip worth buying, or a trend you'd rather step back from?
                            </p>
                        </td>
                    </tr>
${ctaButton({ label: 'Review position', gradient: false, solidColor: '#D4A017' })}
                    <tr><td class="wows-pad" style="padding: 0 40px 16px 40px; font-size: 0; line-height: 0;">&nbsp;</td></tr>${emailFooter('You set this price alert yourself — manage or remove it any time.', true)}`, '{{dashboardUrl}}/assets/images/landing-hero-dark.webp', '{{symbol}} just crossed your lower price target of {{targetPrice}}.');

export const VOLUME_ALERT_EMAIL_TEMPLATE = emailShell('Volume alert: {{symbol}}', `
${alertHeader({ kicker: 'Volume alert', accentBg: '#2E1E4F', icon: '📊', title: '{{symbol}} is trading on unusual volume' })}
                    <tr>
                        <td class="wows-pad" style="padding: 0 40px 24px 40px;">
                            <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" class="wows-panel" style="background-color: #111111; border: 1px solid #222222; border-radius: 14px;">
                                <tr>
                                    <td width="4" style="background-color: #9B72F5; border-radius: 14px 0 0 14px; font-size: 0; line-height: 0;">&nbsp;</td>
                                    <td style="padding: 24px 28px;">
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                                            <tr>
                                                <td valign="top">
                                                    <p class="wows-ink" style="margin: 0; font-size: 24px; font-weight: 800; color: #ffffff; letter-spacing: -0.01em;">{{symbol}}</p>
                                                    <p class="wows-ink-faint" style="margin: 4px 0 0 0; font-size: 14px; font-weight: 500; color: #9CA3AF;">{{company}}</p>
                                                </td>
                                                <td align="right" valign="top">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #9CA3AF;">Volume</p>
                                                    <p class="wows-stat" style="margin: 4px 0 0 0; font-size: 32px; font-weight: 800; letter-spacing: -0.02em; color: #9B72F5;">{{currentVolume}}</p>
                                                </td>
                                            </tr>
                                        </table>
                                        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid #222222;">
                                            <tr>
                                                <td>
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #9CA3AF;">Price</p>
                                                    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin-top: 4px;">
                                                        <tr>
                                                            <td style="font-size: 18px; font-weight: 800; color: {{priceColor}};">{{currentPrice}}</td>
                                                            <td style="padding-left: 8px; font-size: 14px; font-weight: 700; color: {{priceColor}};">{{changeDirection}} {{changePercent}}</td>
                                                        </tr>
                                                    </table>
                                                </td>
                                                <td align="right">
                                                    <p class="wows-ink-faint" style="margin: 0; font-size: 12px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #9CA3AF;">20-day avg volume</p>
                                                    <p class="wows-ink" style="margin: 4px 0 0 0; font-size: 18px; font-weight: 800; color: #ffffff;">{{averageVolume}}</p>
                                                </td>
                                            </tr>
                                        </table>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
${insightPanel(`
                                        <p class="wows-text" style="margin: 0 0 12px 0; font-size: 15px; line-height: 1.6; color: #D1D5DB;">
                                            <strong style="color: #ffffff; font-weight: 700;">Spike</strong>&nbsp; {{volumeSpike}} above the 20-day average — {{alertMessage}}
                                        </p>
                                        <p style="margin: 0; font-size: 13.5px; line-height: 1.6; color: #9CA3AF;">
                                            💡 Heavy volume usually means news, a large position changing hands, or renewed interest — it's a cue to look closer, not a signal on its own.
                                        </p>`)}
${ctaButton({ label: 'View chart', gradient: false, solidColor: '#D4A017' })}
                    <tr>
                        <td class="wows-pad" style="padding: 12px 40px 24px 40px;">
                            <p style="margin: 0; font-size: 12px; line-height: 1.6; color: #9CA3AF; text-align: center; font-style: italic;">
                                Informational only, not investment advice. Volume alone doesn't determine direction.
                            </p>
                        </td>
                    </tr>${emailFooter('You set this volume alert yourself — manage or remove it any time.', true)}`, '{{dashboardUrl}}/assets/images/footer-bull-bear.webp', '{{symbol}} is trading {{volumeSpike}} above its 20-day average volume.');