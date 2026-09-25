'use client';

import React from 'react';
import type { CryptoVenue } from '../../lib/market-engine/types';
import { parseNormalizedSymbol } from '../../lib/market-engine/market-resolver';
import { ExternalLink } from 'lucide-react';

export interface PairInfoViewProps {
  symbol: string;
  venue?: CryptoVenue;
  className?: string;
}

interface AssetProfile {
  name: string;
  ticker: string;
  description: string;
  launched: string;
  currency: string;
  tags: string[];
  links: { label: string; url: string }[];
}

const CRYPTO_PROFILES: Record<string, AssetProfile> = {
  BTC: {
    name: 'Bitcoin',
    ticker: 'BTC',
    description:
      'Bitcoin (BTC) is a decentralized cryptocurrency launched in 2009 by Satoshi Nakamoto. Users are able to generate BTC through the process of proof-of-work mining. Bitcoin is designed with a fixed hard cap supply of 21,000,000 coins and acts as a global, non-sovereign digital store of value.',
    launched: '2009-01-03',
    currency: 'USD',
    tags: [
      'mineable',
      'pow',
      'sha-256',
      'store-of-value',
      'state-channel',
      'lightning-network',
      'coinbase-ventures-portfolio',
      'binance-labs-portfolio',
      'blockchain-capital-portfolio',
    ],
    links: [
      { label: 'bitcoin.org', url: 'https://bitcoin.org' },
      { label: 'Reddit', url: 'https://reddit.com/r/bitcoin' },
      { label: 'Source', url: 'https://github.com/bitcoin/bitcoin' },
      { label: 'Explorer', url: 'https://mempool.space' },
    ],
  },
  ETH: {
    name: 'Ethereum',
    ticker: 'ETH',
    description:
      'Ethereum is a decentralized open-source blockchain featuring smart contract functionality. Ether is the native cryptocurrency of the platform, powering decentralized applications (dApps), DeFi protocols, and token standards.',
    launched: '2015-07-30',
    currency: 'USD',
    tags: [
      'pos',
      'smart-contracts',
      'layer-1',
      'defi',
      'erc-20',
      'evm',
      'staking',
      'coinbase-ventures-portfolio',
      'paradigm-portfolio',
    ],
    links: [
      { label: 'ethereum.org', url: 'https://ethereum.org' },
      { label: 'Reddit', url: 'https://reddit.com/r/ethereum' },
      { label: 'Source', url: 'https://github.com/ethereum/go-ethereum' },
      { label: 'Explorer', url: 'https://etherscan.io' },
    ],
  },
  SOL: {
    name: 'Solana',
    ticker: 'SOL',
    description:
      'Solana is a high-performance blockchain supporting builders around the world to create crypto apps that scale today. It utilizes Proof of History (PoH) combined with Proof of Stake (PoS) to achieve rapid sub-second settlement.',
    launched: '2020-03-23',
    currency: 'USD',
    tags: [
      'layer-1',
      'pos',
      'proof-of-history',
      'high-throughput',
      'defi',
      'multicoin-capital-portfolio',
    ],
    links: [
      { label: 'solana.com', url: 'https://solana.com' },
      { label: 'Reddit', url: 'https://reddit.com/r/solana' },
      { label: 'Source', url: 'https://github.com/solana-labs/solana' },
      { label: 'Explorer', url: 'https://solscan.io' },
    ],
  },
};

export const PairInfoView: React.FC<PairInfoViewProps> = ({
  symbol,
  venue = 'okx',
  className = '',
}) => {
  const { base, quote } = parseNormalizedSymbol(symbol);
  const profile = CRYPTO_PROFILES[base.toUpperCase()] || {
    name: base,
    ticker: base,
    description: `${base} is an active digital asset traded across global cryptocurrency exchanges with real-time continuous market settlement.`,
    launched: '—',
    currency: quote || 'USD',
    tags: ['digital-asset', 'crypto', 'layer-1', 'traded'],
    links: [{ label: 'Market Explorer', url: `https://coinmarketcap.com/currencies/${base.toLowerCase()}/` }],
  };

  const exchangeDisplay = `${venue.toUpperCase()}:${base}${quote}`;

  return (
    <div className={`flex flex-col h-full bg-surface-1 text-text-primary p-4 sm:p-5 select-none overflow-y-auto font-sans ${className}`}>
      {/* ── Title & Status Badges (Matching Image 3) ── */}
      <div className="flex items-center gap-2.5 mb-3 flex-wrap">
        <h2 className="text-lg sm:text-xl font-bold text-text-primary tracking-tight">{profile.name}</h2>
        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-3 text-text-secondary border border-hairline font-semibold">
          {exchangeDisplay}
        </span>
        <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-positive border border-emerald-500/30 font-semibold tracking-wide">
          Active
        </span>
      </div>

      {/* ── Description Paragraph (Matching Image 3) ── */}
      <p className="text-xs text-text-secondary leading-relaxed mb-4 max-w-4xl">
        {profile.description}
      </p>

      {/* ── Key Metadata Grid (Launched, Currency) ── */}
      <div className="flex items-center gap-8 text-xs mb-4">
        <div>
          <span className="text-text-muted mr-2">Launched</span>
          <strong className="text-text-primary font-bold">{profile.launched}</strong>
        </div>
        <div>
          <span className="text-text-muted mr-2">Currency</span>
          <strong className="text-text-primary font-bold">{profile.currency}</strong>
        </div>
      </div>

      {/* ── Tag Pills (Matching Image 3) ── */}
      <div className="flex flex-wrap gap-1.5 mb-5">
        {profile.tags.map((tag) => (
          <span
            key={tag}
            className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-surface-2 text-text-secondary border border-hairline hover:text-text-primary transition-colors"
          >
            {tag}
          </span>
        ))}
      </div>

      {/* ── External Links (Matching Image 3: bitcoin.org, Reddit, Source, Explorer) ── */}
      <div className="flex items-center gap-4 text-xs font-medium text-text-secondary pt-2 border-t border-hairline/60">
        {profile.links.map((link) => (
          <a
            key={link.label}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-brand-500 transition-colors"
          >
            <ExternalLink className="w-3 h-3 text-text-muted" />
            <span>{link.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
};

export default PairInfoView;
