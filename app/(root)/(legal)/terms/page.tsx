import type { Metadata } from "next";
import Link from "next/link";
import { buildMetadata } from "@/lib/seo";

export const metadata: Metadata = buildMetadata({
    title: "Terms of Service",
    description:
        "The terms governing your use of WOWS — account rules, acceptable use, intellectual property, and the limits of the service.",
    path: "/terms",
});

const LAST_UPDATED = "2 August 2026";

const TermsPage = () => (
    <>
        <h1>Terms of Service</h1>
        <p className="mt-3 inline-flex items-center rounded-full border border-hairline bg-surface-2 px-2.5 py-1 text-xs font-medium text-gray-500">
            Last updated {LAST_UPDATED}
        </p>

        <p className="mt-8">
            These terms govern your use of WOWS (&quot;the platform&quot;), operated by Shain Studio
            (&quot;we&quot;, &quot;us&quot;). By creating an account or using the platform, you agree
            to them. If you do not agree, do not use the platform.
        </p>

        <h2>1. What WOWS is</h2>
        <p>
            WOWS is an educational market-analysis and trading-simulation platform. It provides
            charts, market data, Schema market intelligence and a simulated trading account funded with
            virtual currency. It does not handle real money and does not execute real trades. The{" "}
            <Link href="/disclaimer">Risk Disclaimer</Link> forms part of these terms and sets out
            important limits on everything the platform provides — please read it.
        </p>

        <h2>2. Eligibility and accounts</h2>
        <ul>
            <li>
                You must be at least 18 years old, or the age of majority in your jurisdiction if
                higher, to create an account.
            </li>
            <li>
                Registration currently requires a valid invitation code. Codes are issued at our
                discretion and may be withdrawn or rotated at any time.
            </li>
            <li>
                You must provide accurate registration information and keep it up to date. You are
                responsible for everything that happens under your account.
            </li>
            <li>
                You are responsible for keeping your password confidential. Tell us promptly if you
                believe your account has been accessed without your authorisation.
            </li>
            <li>One person may not maintain multiple accounts to gain an advantage on the platform.</li>
        </ul>

        <h2>3. Acceptable use</h2>
        <p>You agree not to:</p>
        <ul>
            <li>
                scrape, harvest, mirror or systematically extract data from the platform, or resell
                or redistribute any market data obtained through it;
            </li>
            <li>
                access the platform by automated means, or place simulated orders programmatically at
                a rate a human could not, other than where we have expressly permitted it;
            </li>
            <li>
                attempt to probe, bypass or defeat authentication, rate limits or any other security
                or access control;
            </li>
            <li>
                interfere with the platform&apos;s operation or impose an unreasonable load on it or
                on the third-party services it depends on;
            </li>
            <li>
                use the platform to break the law, to infringe anyone&apos;s rights, or to promote or
                facilitate financial fraud;
            </li>
            <li>
                present output from the platform — including Schema-generated content — to others as
                professional financial advice, or hold yourself out as licensed on the basis of it;
            </li>
            <li>reverse engineer or attempt to extract the source of any part of the platform.</li>
        </ul>
        <p>
            We may suspend or terminate any account that breaches these terms, at our discretion and
            without notice.
        </p>

        <h2>4. Your content</h2>
        <p>
            You retain ownership of the content you submit — watchlists, alerts, simulated orders and
            Schema prompts. You grant us a limited licence to store, process and transmit that
            content solely to operate and improve the platform. Schema prompts are transmitted to
            third-party model providers to generate a response; see the{" "}
            <Link href="/privacy">Privacy Policy</Link>.
        </p>

        <h2>5. Our content and third-party rights</h2>
        <p>
            The platform, its design, its code and its branding are owned by Shain Studio and
            protected by intellectual property law. Nothing in these terms transfers any of those
            rights to you.
        </p>
        <p>
            The platform incorporates third-party components under their own licences, including the
            TradingView Advanced Charts library, which is licensed to us and may not be extracted,
            copied or reused from the platform. Market data, news and Schema output are supplied by third
            parties and remain subject to their respective terms.
        </p>

        <h2>6. Simulated accounts are not property</h2>
        <p>
            Virtual currency, simulated positions, portfolio values and any ranking or statistic
            derived from them have no monetary value, are not redeemable for anything, and are not
            your property. We may reset, adjust, recalculate or remove simulated balances and
            histories — for example to correct a data error, fix a defect, or respond to abuse.
        </p>

        <h2>7. Availability and changes</h2>
        <p>
            The platform is provided on an &quot;as is&quot; and &quot;as available&quot; basis. We
            may change, suspend or discontinue any part of it, including features you rely on, at any
            time. We may update these terms; where changes are material we will take reasonable steps
            to bring them to your attention, and continued use after they take effect means you
            accept them.
        </p>

        <h2>8. Limitation of liability</h2>
        <p>
            To the fullest extent permitted by law, Shain Studio is not liable for any indirect,
            incidental, special, consequential or punitive damages, or for any loss of profits,
            revenue, data or goodwill, arising from your use of or inability to use the platform —
            including any decision you make in reliance on data, Schema output or simulated results
            obtained through it. Nothing in these terms excludes liability that cannot lawfully be
            excluded.
        </p>

        <h2>9. Termination</h2>
        <p>
            You may stop using the platform and delete your account at any time from your account
            settings; deletion removes your account and its associated data as described in the{" "}
            <Link href="/privacy">Privacy Policy</Link>. We may suspend or terminate your access if
            you breach these terms or if we discontinue the platform.
        </p>

        <h2>10. Contact</h2>
        <p>
            Questions about these terms can be directed to Shain Studio through the contact details
            published at{" "}
            <a href="https://www.shainwaiyan.com" target="_blank" rel="noopener noreferrer">
                shainwaiyan.com
            </a>
            .
        </p>
    </>
);

export default TermsPage;
