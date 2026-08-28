export async function getExecutionPrice(symbol: string, assetType: string) {
    void assetType;
    if (symbol === 'AAPL') return 150.00;
    return 100.00;
}
export async function getPricesForSymbols(symbols: { symbol: string }[]) {
    const res: Record<string, number> = {};
    for (const s of symbols) {
        res[s.symbol] = s.symbol === 'AAPL' ? 150.00 : 100.00;
    }
    return res;
}
export async function getQuotesForSymbols(symbols: { symbol: string }[]) {
    const res: Record<string, { price: number; changePercent: number }> = {};
    for (const s of symbols) {
        res[s.symbol] = { price: 150.00, changePercent: 0 };
    }
    return res;
}
