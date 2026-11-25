import Link from "next/link";
import { ChevronRight, Crown, ExternalLink, Trophy } from "lucide-react";
import { getLeaderboard } from "@/lib/actions/paperTrading.actions";
import { fmtUSD, fmtPct, pnlColor } from "@/components/trade/format";
import { Table, Td, EmptyState } from "@/components/trade/TableComponents";

export default async function TradeLeaderboardPanel() {
  const leaderboard = await getLeaderboard();
  return (
    <div className="order-last min-w-0 lg:col-start-1 lg:row-start-2 lg:order-3 neu-card rounded-2xl sm:rounded-3xl border border-[var(--neu-rim)] bg-[var(--neu-surface)] p-3 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between border-b border-[var(--neu-rim-dark)] pb-3 mb-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h3 className="text-sm font-bold text-text-primary">
            Community Trader Leaderboard
          </h3>
        </div>
        <Link
          href="/trade/leaderboard"
          className="text-xs font-semibold text-text-secondary hover:text-amber-400 flex items-center gap-1 transition-colors"
        >
          Full Rankings <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      <div>
        {leaderboard.length === 0 ? (
          <EmptyState title="No Ranked Traders" description="Leaderboard rankings update dynamically." />
        ) : (
          <>
            {/* ── Mobile-Optimized List (< sm) ── */}
            <div className="block sm:hidden space-y-1.5">
              {leaderboard.map((e) => {
                const traderLink = e.publicId ? `/trader/${e.publicId}` : "/trade/leaderboard";

                return (
                  <Link
                    key={e.rank}
                    href={traderLink}
                    className={`flex items-center justify-between p-2.5 rounded-xl transition-all active:scale-[0.99] border ${
                      e.isCurrentUser
                        ? "bg-amber-500/10 border-amber-500/30 shadow-xs"
                        : "bg-transparent border-[var(--neu-rim-dark)]/25 hover:bg-[var(--neu-surface-raised)]"
                    }`}
                  >
                    {/* Left: Rank & Trader Info */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-6 flex justify-center shrink-0">
                        {e.rank === 1 ? (
                          <Crown className="h-4.5 w-4.5 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]" />
                        ) : e.rank === 2 ? (
                          <Trophy className="h-4.5 w-4.5 text-purple-400" />
                        ) : e.rank === 3 ? (
                          <Trophy className="h-4.5 w-4.5 text-amber-500" />
                        ) : (
                          <span className="text-text-muted font-mono text-xs font-semibold">#{e.rank}</span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-xs text-text-primary truncate max-w-[130px]">
                            {e.name}
                          </span>
                          {e.isCurrentUser && (
                            <span className="rounded neu-inset-sm px-1.5 py-0.2 text-[9px] font-bold text-amber-500 shrink-0">YOU</span>
                          )}
                        </div>
                        <div className="text-[11px] font-mono text-text-muted mt-0.5">
                          {fmtUSD(e.equity)}
                        </div>
                      </div>
                    </div>

                    {/* Right: Total Return & Chevron */}
                    <div className="flex items-center gap-2.5 shrink-0 text-right">
                      <div>
                        <div className={`font-mono text-xs font-bold ${pnlColor(e.totalReturnPercent)}`}>
                          {fmtPct(e.totalReturnPercent)}
                        </div>
                        <div className="text-[9px] uppercase tracking-wider text-text-muted font-medium">
                          Return
                        </div>
                      </div>
                      <span className="inline-flex items-center justify-center h-7 w-7 rounded-lg neu-btn text-text-secondary">
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* ── Desktop View (>= sm) ── */}
            <div className="hidden sm:block">
              <Table headers={["Rank", "Trader", "Account Equity", "Total Return", "Desk Profile"]} className="text-xs sm:text-sm" containerClassName="-mx-1 sm:mx-0">
                {leaderboard.map((e) => {
                  const traderLink = e.publicId ? `/trader/${e.publicId}` : "/trade/leaderboard";

                  return (
                    <tr
                      key={e.rank}
                      className={`group transition-colors cursor-pointer ${
                        e.isCurrentUser ? "bg-amber-500/10 hover:bg-amber-500/15" : "hover:bg-[var(--neu-surface-raised)]"
                      }`}
                    >
                      <Td>
                        <Link href={traderLink} className="inline-flex items-center gap-1.5 font-bold text-text-primary">
                          {e.rank === 1 ? (
                            <Crown className="h-4 w-4 text-yellow-400 drop-shadow-[0_0_6px_rgba(250,204,21,0.6)]" />
                          ) : e.rank === 2 ? (
                            <Trophy className="h-4 w-4 text-purple-400" />
                          ) : e.rank === 3 ? (
                            <Trophy className="h-4 w-4 text-amber-500" />
                          ) : (
                            <span className="text-text-muted font-mono text-xs">#{e.rank}</span>
                          )}
                          {e.rank <= 3 && <span>#{e.rank}</span>}
                        </Link>
                      </Td>
                      <Td className="font-medium">
                        <Link href={traderLink} className="flex items-center gap-2 text-text-primary group-hover:text-amber-400 transition-colors">
                          <span>{e.name}</span>
                          {e.isCurrentUser && (
                            <span className="rounded-md neu-inset-sm px-1.5 py-0.5 text-[10px] font-bold text-amber-500">YOU</span>
                          )}
                        </Link>
                      </Td>
                      <Td mono className="font-semibold">
                        <Link href={traderLink} className="block text-text-primary">
                          {fmtUSD(e.equity)}
                        </Link>
                      </Td>
                      <Td mono className={`font-bold ${pnlColor(e.totalReturnPercent)}`}>
                        <Link href={traderLink} className="block">
                          {fmtPct(e.totalReturnPercent)}
                        </Link>
                      </Td>
                      <Td>
                        <Link
                          href={traderLink}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg neu-btn text-[11px] font-mono text-text-secondary group-hover:text-amber-400 transition-all"
                        >
                          View Desk <ExternalLink className="h-2.5 w-2.5" />
                        </Link>
                      </Td>
                    </tr>
                  );
                })}
              </Table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
