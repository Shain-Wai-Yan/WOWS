export async function getExecutionPrice(symbol, assetType) {
    if (symbol === 'AAPL') return 150.00;
    return 100.00;
}
export async function getPricesForSymbols(symbols) {
    const res = {};
    for (const s of symbols) {
        res[s.symbol] = s.symbol === 'AAPL' ? 150.00 : 100.00;
    }
    return res;
}
export async function getQuotesForSymbols(symbols) {
    const res = {};
    for (const s of symbols) {
        res[s.symbol] = { price: 150.00, changePercent: 0 };
    }
    return res;
}
