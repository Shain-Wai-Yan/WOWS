import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { buildMetadata } from "@/lib/seo";
import { getCountryMacroProfile } from "@/lib/macro/snapshots/world-indicators";
import { SOVEREIGN_REGISTRY, getSovereign } from "@/lib/macro/registry/sovereigns";
import { getCentralBank } from "@/lib/macro/registry/central-banks";
import { getCentralBanksData, getPublishedSovereignDossier } from "@/lib/macro/service";
import { SovereignPolicyDashboard } from "@/components/economy/SovereignPolicyDashboard";
import {
  Landmark,
  ArrowLeft,
  Sparkles,
  ExternalLink,
  Info,
  TrendingUp,
  TrendingDown,
  Building2,
  Calendar,
  Globe,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MacroDataPoint } from "@/lib/macro/types";

interface CountryPageProps {
  params: Promise<{ country: string }>;
}

const COUNTRY_EQUITIES_MAP: Record<
  string,
  Array<{ symbol: string; name: string; sector: string }>
> = {
  USA: [
    { symbol: "AAPL", name: "Apple Inc.", sector: "Consumer Tech" },
    { symbol: "MSFT", name: "Microsoft Corporation", sector: "Software & Cloud" },
    { symbol: "NVDA", name: "NVIDIA Corporation", sector: "Semiconductors" },
    { symbol: "AMZN", name: "Amazon.com Inc.", sector: "E-Commerce & AWS" },
    { symbol: "JPM", name: "JPMorgan Chase & Co.", sector: "Banking" },
    { symbol: "XOM", name: "Exxon Mobil Corp", sector: "Energy" },
  ],
  CHN: [
    { symbol: "BABA", name: "Alibaba Group", sector: "E-Commerce" },
    { symbol: "TCEHY", name: "Tencent Holdings", sector: "Gaming & Social" },
    { symbol: "JD", name: "JD.com Inc", sector: "Retail Logistics" },
    { symbol: "BIDU", name: "Baidu Inc", sector: "Search & AI" },
    { symbol: "NIO", name: "NIO Inc", sector: "Electric Vehicles" },
  ],
  JPN: [
    { symbol: "7203", name: "Toyota Motor Corp", sector: "Automotive" },
    { symbol: "6758", name: "Sony Group Corp", sector: "Consumer Electronics & Gaming" },
    { symbol: "8306", name: "Mitsubishi UFJ Financial", sector: "Banking" },
    { symbol: "9984", name: "SoftBank Group", sector: "Tech Investments" },
    { symbol: "8035", name: "Tokyo Electron", sector: "Semiconductor Equipment" },
  ],
  DEU: [
    { symbol: "SAP", name: "SAP SE", sector: "Enterprise Software" },
    { symbol: "SIE", name: "Siemens AG", sector: "Industrial Automation" },
    { symbol: "ALV", name: "Allianz SE", sector: "Insurance" },
    { symbol: "VOW3", name: "Volkswagen AG", sector: "Automotive" },
    { symbol: "BMW", name: "Bayerische Motoren Werke", sector: "Automotive" },
  ],
  GBR: [
    { symbol: "SHEL", name: "Shell plc", sector: "Energy & Gas" },
    { symbol: "AZN", name: "AstraZeneca plc", sector: "Pharmaceuticals" },
    { symbol: "HSBC", name: "HSBC Holdings plc", sector: "Global Banking" },
    { symbol: "BP", name: "BP plc", sector: "Energy" },
    { symbol: "ULVR", name: "Unilever plc", sector: "Consumer Staples" },
  ],
  IND: [
    { symbol: "RELIANCE", name: "Reliance Industries", sector: "Energy & Telecom" },
    { symbol: "TCS", name: "Tata Consultancy Services", sector: "IT Services" },
    { symbol: "HDFCBANK", name: "HDFC Bank", sector: "Banking" },
    { symbol: "INFY", name: "Infosys Limited", sector: "IT Services" },
  ],
  FRA: [
    { symbol: "MC", name: "LVMH Moët Hennessy", sector: "Luxury Goods" },
    { symbol: "TTE", name: "TotalEnergies SE", sector: "Energy" },
    { symbol: "OR", name: "L'Oréal S.A.", sector: "Personal Care" },
    { symbol: "AIR", name: "Airbus SE", sector: "Aerospace & Defense" },
  ],
  BRA: [
    { symbol: "PBR", name: "Petrobras", sector: "Oil & Gas" },
    { symbol: "VALE", name: "Vale S.A.", sector: "Iron Ore & Mining" },
    { symbol: "ITUB", name: "Itaú Unibanco", sector: "Banking" },
    { symbol: "NU", name: "Nu Holdings", sector: "Digital Banking" },
  ],
  CAN: [
    { symbol: "RY", name: "Royal Bank of Canada", sector: "Banking" },
    { symbol: "TD", name: "Toronto-Dominion Bank", sector: "Banking" },
    { symbol: "ENB", name: "Enbridge Inc", sector: "Energy Infrastructure" },
    { symbol: "SHOP", name: "Shopify Inc", sector: "E-Commerce" },
  ],
  AUS: [
    { symbol: "BHP", name: "BHP Group Ltd", sector: "Metals & Mining" },
    { symbol: "CBA", name: "Commonwealth Bank", sector: "Banking" },
    { symbol: "CSL", name: "CSL Limited", sector: "Biotechnology" },
    { symbol: "RIO", name: "Rio Tinto Ltd", sector: "Mining" },
  ],
  KOR: [
    { symbol: "005930", name: "Samsung Electronics", sector: "Semiconductors & Mobile" },
    { symbol: "000660", name: "SK Hynix", sector: "Memory Chips" },
    { symbol: "005380", name: "Hyundai Motor", sector: "Automotive" },
  ],
  SGP: [
    { symbol: "D05", name: "DBS Group Holdings", sector: "Banking" },
    { symbol: "O39", name: "OCBC Bank", sector: "Banking" },
    { symbol: "SE", name: "Sea Limited", sector: "Tech & Gaming" },
    { symbol: "GRAB", name: "Grab Holdings", sector: "Superapp & Mobility" },
  ],
  TWN: [
    { symbol: "2330", name: "Taiwan Semiconductor (TSMC)", sector: "Semiconductors" },
    { symbol: "2317", name: "Hon Hai (Foxconn)", sector: "Electronics Manufacturing" },
    { symbol: "2454", name: "MediaTek", sector: "Fabless Chip Design" },
  ],
  NLD: [
    { symbol: "ASML", name: "ASML Holding", sector: "Semiconductor Lithography" },
    { symbol: "PRX", name: "Prosus N.V.", sector: "Tech Investment" },
    { symbol: "INGA", name: "ING Group", sector: "Banking" },
  ],
  CHE: [
    { symbol: "NESN", name: "Nestlé S.A.", sector: "Consumer Goods" },
    { symbol: "ROG", name: "Roche Holding", sector: "Pharmaceuticals" },
    { symbol: "NOVN", name: "Novartis AG", sector: "Healthcare" },
    { symbol: "UBSG", name: "UBS Group", sector: "Wealth & Banking" },
  ],
  DNK: [
    { symbol: "NOVO-B", name: "Novo Nordisk", sector: "Pharmaceuticals & GLP-1" },
    { symbol: "MAERSK-B", name: "A.P. Møller - Mærsk", sector: "Global Shipping" },
  ],
  SAU: [
    { symbol: "2222", name: "Saudi Aramco", sector: "Oil & Gas" },
    { symbol: "1120", name: "Al Rajhi Bank", sector: "Islamic Banking" },
  ],
  MEX: [
    { symbol: "AMXL", name: "América Móvil", sector: "Telecommunications" },
    { symbol: "FEMSAUBD", name: "FEMSA", sector: "Beverages & Retail" },
    { symbol: "WALMEX", name: "Wal-Mart de México", sector: "Retail" },
  ],
  IDN: [
    { symbol: "BBCA", name: "Bank Central Asia", sector: "Banking" },
    { symbol: "BBRI", name: "Bank Rakyat Indonesia", sector: "Microfinance" },
  ],
  ZAF: [
    { symbol: "NPN", name: "Naspers", sector: "Internet & Media" },
    { symbol: "SBK", name: "Standard Bank Group", sector: "Banking" },
  ],
  SWE: [
    { symbol: "VOLV-B", name: "Volvo Group", sector: "Automotive & Heavy Industry" },
    { symbol: "ERIC-B", name: "Ericsson", sector: "Telecom Equipment" },
    { symbol: "ATCO-A", name: "Atlas Copco", sector: "Industrial Machinery" },
  ],
  NOR: [
    { symbol: "EQNR", name: "Equinor ASA", sector: "Offshore Energy" },
    { symbol: "DNB", name: "DNB Bank ASA", sector: "Banking" },
  ],
  ISR: [
    { symbol: "CHKP", name: "Check Point Software", sector: "Cybersecurity" },
    { symbol: "MNDY", name: "monday.com", sector: "Work OS" },
    { symbol: "TEVA", name: "Teva Pharmaceutical", sector: "Generics & Pharma" },
  ],
};

export async function generateStaticParams() {
  return SOVEREIGN_REGISTRY.map((s) => ({
    country: s.iso3.toLowerCase(),
  }));
}

const COMMON_SLUG_MAP: Record<string, string> = {
  usa: "USA",
  us: "USA",
  "united-states": "USA",
  china: "CHN",
  cn: "CHN",
  japan: "JPN",
  jp: "JPN",
  germany: "DEU",
  de: "DEU",
  uk: "GBR",
  gb: "GBR",
  "united-kingdom": "GBR",
  india: "IND",
  in: "IND",
  france: "FRA",
  fr: "FRA",
  brazil: "BRA",
  br: "BRA",
  canada: "CAN",
  ca: "CAN",
  australia: "AUS",
  au: "AUS",
  korea: "KOR",
  "south-korea": "KOR",
  kr: "KOR",
  singapore: "SGP",
  sg: "SGP",
  italy: "ITA",
  it: "ITA",
  mexico: "MEX",
  mx: "MEX",
  spain: "ESP",
  es: "ESP",
  indonesia: "IDN",
  id: "IDN",
  saudi: "SAU",
  "saudi-arabia": "SAU",
  sa: "SAU",
  turkey: "TUR",
  turkiye: "TUR",
  tr: "TUR",
  switzerland: "CHE",
  ch: "CHE",
  poland: "POL",
  pl: "POL",
  sweden: "SWE",
  se: "SWE",
  "south-africa": "ZAF",
  zaf: "ZAF",
  za: "ZAF",
  norway: "NOR",
  no: "NOR",
  "new-zealand": "NZL",
  nz: "NZL",
  russia: "RUS",
  ru: "RUS",
  argentina: "ARG",
  ar: "ARG",
  netherlands: "NLD",
  holland: "NLD",
  nl: "NLD",
  malaysia: "MYS",
  my: "MYS",
  uae: "ARE",
  "united-arab-emirates": "ARE",
  ae: "ARE",
  thailand: "THA",
  th: "THA",
  vietnam: "VNM",
  vn: "VNM",
  philippines: "PHL",
  ph: "PHL",
  taiwan: "TWN",
  tw: "TWN",
  israel: "ISR",
  il: "ISR",
  "hong-kong": "HKG",
  hk: "HKG",
  chile: "CHL",
  cl: "CHL",
  colombia: "COL",
  co: "COL",
  peru: "PER",
  pe: "PER",
  egypt: "EGY",
  eg: "EGY",
  nigeria: "NGA",
  ng: "NGA",
  belgium: "BEL",
  be: "BEL",
  austria: "AUT",
  at: "AUT",
  ireland: "IRL",
  ie: "IRL",
  portugal: "PRT",
  pt: "PRT",
  greece: "GRC",
  gr: "GRC",
  czechia: "CZE",
  "czech-republic": "CZE",
  cz: "CZE",
  denmark: "DNK",
  dk: "DNK",
  hungary: "HUN",
  hu: "HUN",
  qatar: "QAT",
  qa: "QAT",
  pakistan: "PAK",
  pk: "PAK",
};

export const revalidate = 3600;

function resolveCountry(slug: string) {
  const normalized = slug.trim().toLowerCase();
  const alias = Object.hasOwn(COMMON_SLUG_MAP, normalized) ? COMMON_SLUG_MAP[normalized] : normalized;
  return getSovereign(alias);
}

export async function generateMetadata({ params }: CountryPageProps): Promise<Metadata> {
  const sovereign = resolveCountry((await params).country);
  if (!sovereign) return { title: "Sovereign Dossier Not Found" };

  return buildMetadata({
    title: `${sovereign.name} (${sovereign.iso3}) — Sovereign Economic Dossier`,
    description: `Macroeconomic telemetry, GDP growth, inflation, policy rates, sovereign debt, and key domestic equities for ${sovereign.name}.`,
    path: `/economy/${sovereign.iso3.toLowerCase()}`,
  });
}

export default async function CountryDossierPage({ params }: CountryPageProps) {
  const { country } = await params;
  const sovereign = resolveCountry(country);
  if (!sovereign) notFound();

  const canonicalSlug = sovereign.iso3.toLowerCase();
  if (country !== canonicalSlug) permanentRedirect(`/economy/${canonicalSlug}`);

  const published = await getPublishedSovereignDossier(sovereign.iso3);
  const profile = published ?? getCountryMacroProfile(sovereign.iso3);
  if (!profile) {
    return (
      <section className="container py-8">
        <Link href="/economy" className="text-accent-ink">World Economy</Link>
        <h1 className="mt-4 text-2xl font-bold text-text-primary">{sovereign.name}</h1>
        <p className="mt-2 text-text-secondary">Economic data is temporarily unavailable.</p>
      </section>
    );
  }

  const bankId = profile.centralBankId;
  const centralBank = bankId
    ? (await getCentralBanksData()).find((bank) => bank.id === bankId) ?? getCentralBank(bankId)
    : undefined;

  const domesticEquities = COUNTRY_EQUITIES_MAP[profile.iso3] ?? [];

  const ProvenanceTooltip = ({
    point,
    label,
  }: {
    point: MacroDataPoint<number>;
    label: string;
  }) => {
    return (
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center text-text-muted/50 hover:text-brand-400 transition-colors ml-1 p-0.5 rounded cursor-pointer"
              aria-label={`Source information for ${label}`}
            >
              <Info className="h-3 w-3" />
            </button>
          </TooltipTrigger>
          <TooltipContent
            side="top"
            className="max-w-xs p-2.5 bg-zinc-950 border border-zinc-800 text-zinc-200 rounded-xl shadow-xl z-50 text-[11px]"
          >
            <div className="font-semibold text-text-primary mb-1">
              {label} Provenance
            </div>
            <div className="space-y-1 text-zinc-400 font-mono text-[10px]">
              <div>
                <span className="text-zinc-500">Agency:</span> {point.source}
              </div>
              <div>
                <span className="text-zinc-500">Status:</span>{" "}
                <span className="capitalize font-semibold text-zinc-300">
                  {point.status ? point.status.replace(/_/g, " ") : "Official Reported"}
                </span>
              </div>
              <div>
                <span className="text-zinc-500">Period:</span> {point.period}
              </div>
              {point.observationDate && (
                <div>
                  <span className="text-zinc-500">Obs Date:</span> {point.observationDate}
                </div>
              )}
              <div>
                <span className="text-zinc-500">Verified:</span>{" "}
                {new Date(point.publishedAt).toLocaleDateString()}
              </div>
              {point.nextReleaseEstimatedAt && (
                <div>
                  <span className="text-zinc-500">Next Release:</span>{" "}
                  {new Date(point.nextReleaseEstimatedAt).toLocaleDateString()}
                </div>
              )}
              {point.sourceUrl && (
                <a
                  href={point.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand-400 hover:underline pt-1"
                >
                  Official Source <ExternalLink className="h-2.5 w-2.5" />
                </a>
              )}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  };

  return (
    <div className="mx-auto w-full max-w-[1600px] px-3 pb-16 pt-4 sm:px-6 sm:py-8 lg:px-8 lg:py-10 space-y-6">
      {/* Breadcrumb & Navigation */}
      <div>
        <div className="mb-3 flex items-center gap-2 text-xs text-text-muted">
          <Link
            href="/economy"
            className="hover:text-text-primary transition-colors font-medium flex items-center gap-1"
          >
            <ArrowLeft className="h-3 w-3" />
            World Economy
          </Link>
          <span className="text-text-muted/60">/</span>
          <span className="text-text-primary font-semibold">{profile.name}</span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-3xl sm:text-4xl leading-none">{profile.flag}</span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
                  {profile.name}
                </h1>
                <span className="neu-inset-sm inline-flex items-center rounded-lg px-2 py-0.5 text-xs font-mono font-semibold text-brand-400 border border-[var(--neu-rim-dark)]">
                  {profile.iso3}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5">
                {profile.region} • Sovereign Currency: {profile.currency}
              </p>
            </div>
          </div>

          <Link
            href={`/ai-analyst?prompt=${encodeURIComponent(
              `Conduct an institutional macroeconomic assessment of ${profile.name} (${profile.iso3}). Evaluate its GDP growth, inflation trajectory, sovereign bond yields, and how its economic policy impacts global markets and my watchlist.`
            )}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand-500 hover:bg-brand-400 text-zinc-950 font-semibold text-xs px-3.5 py-2 transition-all shadow-sm"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Analyze {profile.name} with Schema AI
          </Link>
        </div>
      </div>

      {!published && (
        <p className="rounded-xl border border-hairline bg-surface-1 px-4 py-3 text-sm text-text-secondary">
          Showing the reference snapshot. Some indicators may be older or unavailable.
        </p>
      )}

      {/* Sovereign Telemetry Matrix Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        {/* GDP Nominal */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Nominal GDP</span>
            <ProvenanceTooltip point={profile.gdpNominal} label="Nominal GDP" />
          </div>
          <div className="text-xl font-bold font-mono text-text-primary">
            {profile.gdpNominal.status === "not_available" ? "N/A" : `$${profile.gdpNominal.value}T`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.gdpNominal.period}
          </div>
        </div>

        {/* GDP Growth YoY */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Annual GDP Growth</span>
            <ProvenanceTooltip point={profile.gdpGrowthYoY} label="GDP Growth" />
          </div>
          <div
            className={`text-xl font-bold font-mono ${
              profile.gdpGrowthYoY.status === "not_available"
                ? "text-text-muted"
                : profile.gdpGrowthYoY.value >= 0
                ? "text-emerald-500 dark:text-emerald-400"
                : "text-rose-500 dark:text-rose-400"
            }`}
          >
            {profile.gdpGrowthYoY.status === "not_available"
              ? "N/A"
              : `${profile.gdpGrowthYoY.value >= 0 ? "+" : ""}${profile.gdpGrowthYoY.value.toFixed(1)}%`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            YoY {profile.gdpGrowthYoY.period}
          </div>
        </div>

        {/* Inflation CPI */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Inflation (CPI)</span>
            <ProvenanceTooltip point={profile.inflationCPI} label="CPI" />
          </div>
          <div
            className={`text-xl font-bold font-mono ${
              profile.inflationCPI.status === "not_available"
                ? "text-text-muted"
                : profile.inflationCPI.value > 3.0
                ? "text-amber-500"
                : "text-text-primary"
            }`}
          >
            {profile.inflationCPI.status === "not_available"
              ? "N/A"
              : `${profile.inflationCPI.value.toFixed(1)}%`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.inflationCPI.period}
          </div>
        </div>

        {/* Policy Interest Rate */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Policy Rate</span>
            <ProvenanceTooltip point={profile.policyRate} label="Policy Rate" />
          </div>
          <div className="text-xl font-bold font-mono text-brand-400">
            {profile.policyRate.status === "not_available"
              ? "N/A"
              : `${profile.policyRate.value.toFixed(2)}%`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.policyRate.period}
          </div>
        </div>

        {/* 10Y Sovereign Yield */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>10Y Sovereign Yield</span>
            <ProvenanceTooltip point={profile.sovereign10YYield} label="10Y Yield" />
          </div>
          <div className="text-xl font-bold font-mono text-text-primary">
            {profile.sovereign10YYield.status === "not_available"
              ? "N/A"
              : `${profile.sovereign10YYield.value.toFixed(2)}%`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.sovereign10YYield.period}
          </div>
        </div>

        {/* Unemployment */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Unemployment Rate</span>
            <ProvenanceTooltip
              point={profile.unemploymentRate}
              label="Unemployment"
            />
          </div>
          <div className="text-xl font-bold font-mono text-text-muted">
            {profile.unemploymentRate.status === "not_available"
              ? "N/A"
              : `${profile.unemploymentRate.value.toFixed(1)}%`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.unemploymentRate.period}
          </div>
        </div>

        {/* Government Debt / GDP */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Debt-to-GDP</span>
            <ProvenanceTooltip point={profile.debtToGDP} label="Debt to GDP" />
          </div>
          <div
            className={`text-xl font-bold font-mono ${
              profile.debtToGDP.status === "not_available"
                ? "text-text-muted"
                : profile.debtToGDP.value > 100
                ? "text-rose-400"
                : "text-text-muted"
            }`}
          >
            {profile.debtToGDP.status === "not_available"
              ? "N/A"
              : `${profile.debtToGDP.value.toFixed(1)}%`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.debtToGDP.period}
          </div>
        </div>

        {/* Trade Balance */}
        <div className="neu-card rounded-2xl border border-[var(--neu-rim)] p-4 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between text-xs text-text-muted mb-1">
            <span>Trade Balance</span>
            <ProvenanceTooltip
              point={profile.tradeBalance}
              label="Trade Balance"
            />
          </div>
          <div
            className={`text-xl font-bold font-mono ${
              profile.tradeBalance.status === "not_available"
                ? "text-text-muted"
                : profile.tradeBalance.value >= 0
                ? "text-emerald-400"
                : "text-rose-400"
            }`}
          >
            {profile.tradeBalance.status === "not_available"
              ? "N/A"
              : `${profile.tradeBalance.value >= 0 ? "+" : ""}$${profile.tradeBalance.value}B`}
          </div>
          <div className="text-[10px] font-mono text-text-muted mt-1">
            {profile.tradeBalance.period}
          </div>
        </div>
      </div>

      {/* Bloomberg Economics Monetary Policy Dashboard */}
      <SovereignPolicyDashboard profile={profile} centralBank={centralBank} />

      {/* Domestic Capital Markets & Champion Equities */}
      {domesticEquities.length > 0 && (
        <div className="neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] p-4 sm:p-6 shadow-sm bg-[var(--neu-surface)]">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-brand-400" />
                <h2 className="text-base font-bold text-text-primary">
                  Key Domestic Equities &amp; Capital Markets
                </h2>
              </div>
              <p className="text-xs text-text-muted">
                Major corporate champions tracked in WOWS with sovereign economic exposure
              </p>
            </div>
            <div className="neu-inset-sm px-2.5 py-1 rounded-xl text-xs font-mono font-semibold text-text-primary border border-[var(--neu-rim-dark)]">
              Index: {profile.benchmarkIndex.name} ({profile.benchmarkIndex.symbol})
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {domesticEquities.map((stock) => (
              <Link
                key={stock.symbol}
                href={`/stocks/${stock.symbol.toLowerCase()}`}
                prefetch={false}
                className="neu-inset-sm rounded-xl border border-[var(--neu-rim-dark)] p-3 hover:border-brand-400/40 transition-all group flex items-center justify-between"
              >
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold font-mono text-xs text-text-primary group-hover:text-brand-400 transition-colors">
                      {stock.symbol}
                    </span>
                    <span className="text-[10px] text-text-muted">
                      • {stock.sector}
                    </span>
                  </div>
                  <div className="text-xs text-text-muted truncate mt-0.5">
                    {stock.name}
                  </div>
                </div>
                <ExternalLink className="h-3 w-3 text-text-muted/60 group-hover:text-brand-400 transition-colors shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
