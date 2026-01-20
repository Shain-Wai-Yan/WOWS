"use client";

import React from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import WatchlistButton from "@/components/WatchlistButton";
import type { StockWithData } from "@/types/watchlist.types";

type WatchlistTableProps = {
  watchlist: StockWithData[];
};

export default function WatchlistTable({ watchlist }: WatchlistTableProps) {
  if (!watchlist || watchlist.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>My Watchlist</CardTitle>
          <CardDescription>Track your favorite stocks here</CardDescription>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>My Watchlist</CardTitle>
        <CardDescription>
          {watchlist.length} {watchlist.length === 1 ? 'stock' : 'stocks'} tracked
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Symbol</TableHead>
                <TableHead>Company</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">Change</TableHead>
                <TableHead className="text-right">Market Cap</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {watchlist.map((stock) => (
                <TableRow key={stock.symbol}>
                  <TableCell className="font-medium">
                    <Link
                      href={`/stocks/${stock.symbol}`}
                      className="hover:underline text-primary"
                    >
                      {stock.symbol}
                    </Link>
                  </TableCell>
                  <TableCell>{stock.company}</TableCell>
                  <TableCell className="text-right font-mono">
                    {stock.priceFormatted}
                  </TableCell>
                  <TableCell className="text-right">
                    <Badge
                      variant={
                        stock.changePercent && stock.changePercent > 0
                          ? "default"
                          : stock.changePercent && stock.changePercent < 0
                          ? "destructive"
                          : "secondary"
                      }
                    >
                      {stock.changeFormatted}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {stock.marketCap}
                  </TableCell>
                  <TableCell className="text-right">
                    <WatchlistButton
                      symbol={stock.symbol}
                      company={stock.company}
                      isInWatchlist={true}
                      showTrashIcon={true}
                      type="button"
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}
