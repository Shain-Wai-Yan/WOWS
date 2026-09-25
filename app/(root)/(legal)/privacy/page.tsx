import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
    title: "Privacy Policy",
    description:
        "What data WOWS collects, why, which third parties it reaches, how long it is kept, and how to export or delete it.",
    path: "/privacy",
});

const LAST_UPDATED = "25 September 2026";

const PrivacyPage = () => (
    <>
        <h1>Privacy Policy</h1>
        <p className="mt-3 inline-flex items-center rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-xs font-medium text-gray-500">
            Last updated {LAST_UPDATED}
        </p>

        <p className="mt-8">
            This policy explains what WOWS collects, why, who it is shared with, and what control you
            have over it. WOWS is operated by Shain Studio.
        </p>

        <h2>1. What we collect</h2>

        <h3>Account information</h3>
        <ul>
            <li>Your name and email address.</li>
            <li>
                Your password, stored only as a salted hash — we never hold it in a readable form and
                cannot recover it for you.
            </li>
            <li>
                The profile details you give at sign-up: country, investment goals, risk tolerance and
                preferred industry. These personalise your experience and the emails we send.
            </li>
        </ul>

        <h3>Things you create on the platform</h3>
        <ul>
            <li>Your watchlist symbols.</li>
            <li>Your price alerts and their trigger history.</li>
            <li>
                Your simulated trading data: virtual cash balance, positions, orders, executed trades
                and periodic snapshots of your portfolio value over time.
            </li>
            <li>Your email preferences, including whether you have opted out of the daily digest.</li>
        </ul>

        <h3>Technical information</h3>
        <ul>
            <li>
                A session cookie that keeps you signed in. It is strictly necessary for the platform
                to function.
            </li>
            <li>
                When enabled on the production site, Google Analytics collects page views, navigation
                events and standard device/browser information. It uses analytics cookies and similar
                technologies to measure site usage; we do not use this data for advertising or sell it
                to data brokers.
            </li>
            <li>
                Standard server logs generated when your browser makes a request, which may include
                your IP address, user agent and the pages you requested.
            </li>
        </ul>

        <h3>Schema conversation history</h3>
        <p>
            Schema conversations are saved to your account when a response completes. This includes
            your prompts, Schema&apos;s replies and a limited reasoning trace used to restore the
            conversation in the history panel. Conversations are retained for up to 365 days after
            their last update, and you can delete individual conversations from the history panel or
            delete your account to remove all platform data. Messages are also transmitted to the
            selected model provider to generate a response; that provider handles them under its own
            retention policy — see section 3.
        </p>

        <h2>2. Why we use it</h2>
        <ul>
            <li>To create and secure your account and keep you signed in.</li>
            <li>
                To operate the features you use — showing your watchlist, running your simulated
                portfolio, evaluating your resting orders and price alerts.
            </li>
            <li>
                To give Schema context. When you enable it, your watchlist symbols and recent
                related headlines are included in the request so answers relate to what you actually
                follow.
            </li>
            <li>
                To send you service email: a welcome message, price-alert notifications, and the daily
                market digest if you have not opted out.
            </li>
            <li>To diagnose faults, prevent abuse and keep the platform running.</li>
        </ul>
        <p>
            We do not sell your personal data, and we do not share it with advertisers or data
            brokers.
        </p>

        <h2>3. Third parties your data reaches</h2>
        <p>
            Operating WOWS means passing some data to the services below. Each handles it under its
            own privacy policy.
        </p>
        <ul>
            <li>
                <strong>Google (Gemini)</strong> and <strong>Groq</strong> — receive your Schema
                prompts, together with the watchlist symbols and headlines injected as context when
                you enable it. Do not put sensitive personal information into AI prompts.
            </li>
            <li>
                <strong>Finnhub</strong> and <strong>Yahoo Finance</strong> — receive the ticker
                symbols needed to fetch quotes, charts, fundamentals and news. Requests are made by
                our servers, so these providers do not receive your identity or IP address.
            </li>
            <li>
                <strong>Binance, OKX, Bybit, Bitget, Kraken, HTX, Crypto.com, Bitvavo and
                Upbit</strong> — provide public crypto quotes, trades, candles and order books. Some
                live feeds connect from your browser, so the selected exchange can receive your IP
                address, browser network metadata and the market symbols requested.
            </li>
            <li>
                <strong>CoinGecko, Cointelegraph, Decrypt, CoinDesk, Blockworks and Ad Hoc
                News</strong> — provide crypto market metadata and public news feeds. WOWS fetches
                these feeds server-side; they do not receive your account identity from us.
            </li>
            <li>
                <strong>MongoDB Atlas</strong> — hosts the database holding your account and platform
                data.
            </li>
            <li>
                <strong>Google Analytics</strong> — receives usage and device/browser information from
                the production site to help us understand traffic and improve WOWS.
            </li>
            <li>
                <strong>Inngest</strong> — runs our scheduled and background jobs; job payloads can
                include your email address and name.
            </li>
            <li>
                <strong>Our email provider</strong> — receives your email address and message content
                in order to deliver platform email.
            </li>
            <li>
                <strong>Our hosting provider</strong> — processes requests to the platform and
                generates the server logs described above.
            </li>
        </ul>
        <p>
            These providers operate in various countries, so your data may be processed outside your
            own. We choose established providers and pass them the minimum needed to deliver the
            feature.
        </p>

        <h2>4. How long we keep it</h2>
        <p>
            Account and platform data is kept for as long as your account exists. Portfolio value
            snapshots are capped at the most recent 500 points per user, with older ones discarded
            automatically. Session cookies expire on their own schedule. Server logs are retained for
            a limited period by our hosting provider.
        </p>

        <h2>5. Your choices and rights</h2>
        <p>
            Ranked paper-trading accounts have a public aggregate profile by default. It may show
            your account name, simulated equity and return, performance history, aggregate
            statistics, current holdings, quantities, entry prices, recent simulated trades and
            trade notes, and selected profile cosmetics. Open orders remain private. You can hide the profile in
            Settings; your leaderboard result then appears anonymously and the profile URL stops working.
        </p>
        <ul>
            <li>
                <strong>Review and correct.</strong> Your profile details can be viewed and edited at
                any time in account settings.
            </li>
            <li>
                <strong>Opt out of email.</strong> Every daily digest carries a one-click unsubscribe
                link that works without signing in, and the same setting is available in account
                settings. Essential account email — such as security notices — is not covered by the
                opt-out.
            </li>
            <li>
                <strong>Delete everything.</strong> Deleting your account from account settings
                permanently removes your account together with your watchlist, alerts, and all
                simulated trading records. This cannot be undone.
            </li>
            <li>
                <strong>Ask us.</strong> Depending on where you live you may have additional rights,
                including to a copy of your data or to object to certain processing. Contact us and we
                will do our best to help.
            </li>
        </ul>

        <h2>6. Security</h2>
        <p>
            Passwords are hashed, sessions are cookie-based, and all third-party API credentials are
            held server-side and never exposed to your browser. That said, no online service can
            guarantee absolute security, and you should use a strong, unique password.
        </p>

        <h2>7. Children</h2>
        <p>
            WOWS is not intended for anyone under 18. We do not knowingly collect data from children.
            If you believe a child has created an account, contact us and we will remove it.
        </p>

        <h2>8. Changes and contact</h2>
        <p>
            We may update this policy; the date at the top reflects the current version, and material
            changes will be brought to your attention. Questions can be directed to Shain Studio
            through the contact details published at{" "}
            <a href="https://www.shainwaiyan.com" target="_blank" rel="noopener noreferrer">
                shainwaiyan.com
            </a>
            . See also our <Link href="/terms">Terms of Service</Link> and{" "}
            <Link href="/disclaimer">Risk Disclaimer</Link>.
        </p>
    </>
);

export default PrivacyPage;
