import type { BenchmarkId } from '../../types/market';

/**
 * Exact Paychain hero concentric diagonal arcs (top-right subtle white waves)
 */
export function PaychainHeroWaves() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 375 260"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
    >
      <g fill="none" stroke="rgba(255,255,255,0.11)" strokeWidth="1.2">
        <path d="M 190 -30 Q 260 95 410 155" />
        <path d="M 212 -30 Q 280 90 415 140" />
        <path d="M 234 -30 Q 298 85 420 125" />
        <path d="M 256 -30 Q 316 80 425 110" />
        <path d="M 278 -30 Q 334 75 430 95" />
        <path d="M 300 -30 Q 352 68 435 80" />
        <path d="M 322 -30 Q 370 60 440 65" />
      </g>
    </svg>
  );
}

/**
 * Exact Paychain convex white dome arch rising gently into the #6172F3 hero behind the card
 */
export function PaychainHeroArch({ fill = '#f8f9fc' }: { fill?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 375 56"
      preserveAspectRatio="none"
      className="absolute bottom-0 inset-x-0 w-full h-11 pointer-events-none select-none block"
    >
      <path d="M0,56 L0,36 Q187.5,-10 375,36 L375,56 Z" fill={fill} />
    </svg>
  );
}

/**
 * Paychain-style dotted geometric brand emblem for the holographic card top-left
 */
export function OneBasketCardLogo() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
      <circle cx="8" cy="10" r="3.2" fill="white" />
      <circle cx="16" cy="7" r="3.2" fill="white" />
      <circle cx="16" cy="16" r="3.2" fill="white" />
      <circle cx="24" cy="13" r="3.2" fill="white" />
      <circle cx="12" cy="24" r="3.2" fill="white" />
      <circle cx="21" cy="22" r="3.2" fill="white" />
    </svg>
  );
}

/**
 * Subtle EMV chip circuit artwork matching Paychain card bottom-right
 */
export function PaychainCardChip() {
  return (
    <svg viewBox="0 0 42 32" className="w-10 h-7 opacity-80" fill="none" aria-hidden="true">
      <rect
        x="1"
        y="1"
        width="40"
        height="30"
        rx="6"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.2"
        fill="rgba(255,255,255,0.08)"
      />
      <path
        d="M1 11 H14 M1 21 H14 M28 11 H41 M28 21 H41 M14 1 V31 M28 1 V31 M14 16 H28"
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="1.1"
      />
    </svg>
  );
}

/**
 * Bespoke Paychain two-tone fintech icons (#5063F0 indigo + #8A9BFF + #FDE272 warm gold)
 */
export function PaychainActionIcon({
  kind,
}: {
  kind: 'add' | 'calibrate' | 'rebalance' | 'backup';
}) {
  if (kind === 'add') {
    // Envelope / Add-to-basket icon with gold coin accent (matches Paychain Transfer)
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <path
          d="M5 13.5C5 12.1 5.8 10.9 7 10.2L14.5 6C15.4 5.5 16.6 5.5 17.5 6L25 10.2C26.2 10.9 27 12.1 27 13.5V22.5C27 24.4 25.4 26 23.5 26H8.5C6.6 26 5 24.4 5 22.5V13.5Z"
          fill="#5567F2"
        />
        <path
          d="M9 12.5C9 11.4 9.9 10.5 11 10.5H21C22.1 10.5 23 11.4 23 12.5V19H9V12.5Z"
          fill="#8A9BFF"
        />
        <circle cx="16" cy="17.5" r="4.5" fill="#FDE272" />
        <path
          d="M16 15.2V19.8M13.7 17.5H18.3"
          stroke="#4353D8"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (kind === 'calibrate') {
    // Wallet / Target calibration icon with gold badge (matches Paychain Pay)
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <rect x="4.5" y="10" width="23" height="15.5" rx="4.5" fill="#5567F2" />
        <path
          d="M8.5 8.5C8.5 7.1 9.6 6 11 6H21C22.4 6 23.5 7.1 23.5 8.5V10H8.5V8.5Z"
          fill="#92A2FF"
        />
        <circle cx="16" cy="17.5" r="4.2" fill="#EEF4FF" />
        <circle cx="16" cy="17.5" r="2" fill="#5567F2" />
        <circle cx="22.5" cy="12" r="3" fill="#FDE272" />
      </svg>
    );
  }

  if (kind === 'rebalance') {
    // Ledger / Rebalance allocation icon with gold plus badge (matches Paychain Top Up)
    return (
      <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
        <rect x="7" y="5.5" width="16.5" height="21" rx="4" fill="#5567F2" />
        <rect x="10.5" y="10" width="9.5" height="2.4" rx="1.2" fill="#C7D7FE" />
        <rect x="10.5" y="14.8" width="6.5" height="2.4" rx="1.2" fill="#C7D7FE" />
        <rect x="10.5" y="19.6" width="5" height="2.4" rx="1.2" fill="#92A2FF" />
        <circle cx="23" cy="21" r="4.5" fill="#FDE272" />
        <path
          d="M23 18.8V23.2M20.8 21H25.2"
          stroke="#4353D8"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // Backup / Vault icon with gold shield accent (matches Paychain Withdraw)
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
      <rect x="4.5" y="11" width="23" height="14.5" rx="4.5" fill="#5567F2" />
      <rect x="8.5" y="6.5" width="15" height="6.5" rx="2.5" fill="#A5F3FC" />
      <rect x="11" y="16.5" width="10" height="3.2" rx="1.6" fill="#C7D7FE" />
      <circle cx="22" cy="11.5" r="3.4" fill="#FDE272" />
    </svg>
  );
}

const BENCHMARK_BADGE: Record<
  BenchmarkId,
  { short: string; bg: string; text: string }
> = {
  SPX: { short: '500', bg: '#2563EB', text: '#FFFFFF' },
  NDX: { short: '100', bg: '#7C3AED', text: '#FFFFFF' },
  NDXT: { short: '科技', bg: '#0891B2', text: '#FFFFFF' },
  N225: { short: '日经', bg: '#EA580C', text: '#FFFFFF' },
  CSI300: { short: '300', bg: '#DC2626', text: '#FFFFFF' },
  CSI500: { short: '500', bg: '#E11D48', text: '#FFFFFF' },
  HSTECH: { short: '恒科', bg: '#0D9488', text: '#FFFFFF' },
  GOLD: { short: 'Au', bg: '#F59E0B', text: '#FFFFFF' },
  CASH: { short: '¥', bg: '#10B981', text: '#FFFFFF' },
};

/**
 * Clean 32px fintech emblem inside the 48px Paychain list tile (replaces tiny dot)
 */
export function BenchmarkEmblem({ benchmarkId }: { benchmarkId: BenchmarkId }) {
  const b = BENCHMARK_BADGE[benchmarkId] ?? {
    short: '基',
    bg: '#6172F3',
    text: '#FFFFFF',
  };
  return (
    <div
      className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-[11px] tracking-tight shadow-xs"
      style={{ backgroundColor: b.bg, color: b.text }}
    >
      {b.short}
    </div>
  );
}
