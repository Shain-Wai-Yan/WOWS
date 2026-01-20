"use client";

import { Badge } from "@/components/ui/badge"

import { TableCell } from "@/components/ui/table"

import { TableBody } from "@/components/ui/table"

import { TableHead } from "@/components/ui/table"

import { TableRow } from "@/components/ui/table"

import { TableHeader } from "@/components/ui/table"

import { Table } from "@/components/ui/table"

import { CardContent } from "@/components/ui/card"

import { CardDescription } from "@/components/ui/card"

import { CardTitle } from "@/components/ui/card"

import { CardHeader } from "@/components/ui/card"

import { Card } from "@/components/ui/card"

import React from "react";
import Link from "next/link";
import WatchlistButton from "@/components/WatchlistButton";
import type { StockWithData } from "@/types/watchlist.types";

type WatchlistTableProps = {
  watchlist: StockWithData[];
};

function WatchlistTable({ watchlist }: WatchlistTableProps) {
  if (!watchlist || watchlist.length === 0) {
    return (
      <div className="rounded-lg border bg-card text-card-foreground shadow-sm">
        <div className="flex flex-col space-y-1.5 p-6">
          <h3 className="text-2xl font-semibold leading-none tracking-tight">My Watchlist</h3>
          <p className="text-sm text-muted-foreground">Track your favorite stocks here</p>
        </div>
        <div className="p-6 pt-0">
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.5}
              stroke="currentColor"
              className="w-16 h-16 mb-4 text-muted-foreground"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M11.48 3.499a.562.562 0 011.04 0l2.125 5.111a.563.563 0 00.475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 00-.182.557l1.285 5.385a.562.562 0 01-.84.61l-4.725-2.885a.563.563 0 00-.586 0L6.982 20.54a.562.562 0 01-.84-.61l1.285-5.385a.563.563 0 00-.182-.557L3.04 10.385a.563.563 0 01.321-.988l5.518-.442a.563.563 0 00.475-.345l2.125-5.111z"
              />
            </svg>
            <p className="text-lg font-medium mb-2">Your watchlist is empty</p>
            <p className="text-sm text-muted-foreground">
              Add stocks to your watchlist to track their performance
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-lg border bg-card text-card-foreground shadow-sm">
      <div className="flex flex-col space-y-1.5 p-6">
        <h3 className="text-2xl font-semibold leading-none tracking-tight">My Watchlist</h3>
        <p className="text-sm text-muted-foreground">
          {watchlist.length} {watchlist.length === 1 ? 'stock' : 'stocks'} tracked
        </p>
      </div>
      <div className="p-6 pt-0">
        <div className="rounded-md border">
          <div className="relative w-full overflow-auto">
            <table className="w-full caption-bottom text-sm">
              <thead className="border-b">
                <tr className="border-b transition-colors hover:bg-muted/50">
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Symbol</th>
                  <th className="h-12 px-4 text-left align-middle font-medium text-muted-foreground">Company</th>
                  <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Price</th>
                  <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Change</th>
                  <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Market Cap</th>
                  <th className="h-12 px-4 text-right align-middle font-medium text-muted-foreground">Action</th>
                </tr>
              </thead>
              <tbody>
                {watchlist.map((stock) => (
                  <tr key={stock.symbol} className="border-b transition-colors hover:bg-muted/50">
                    <td className="p-4 align-middle font-medium">
                      <Link
                        href={`/stocks/${stock.symbol}`}
                        className="hover:underline text-primary"
                      >
                        {stock.symbol}
                      </Link>
                    </td>
                    <td className="p-4 align-middle">{stock.company}</td>
                    <td className="p-4 align-middle text-right font-mono">
                      {stock.priceFormatted}
                    </td>
                    <td className="p-4 align-middle text-right">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          stock.changePercent && stock.changePercent > 0
                            ? "bg-primary text-primary-foreground"
                            : stock.changePercent && stock.changePercent < 0
                            ? "bg-destructive text-destructive-foreground"
                            : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        {stock.changeFormatted}
                      </span>
                    </td>
                    <td className="p-4 align-middle text-right font-mono text-sm">
                      {stock.marketCap}
                    </td>
                    <td className="p-4 align-middle text-right">
                      <WatchlistButton
                        symbol={stock.symbol}
                        company={stock.company}
                        isInWatchlist={true}
                        showTrashIcon={true}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default WatchlistTable;
