import fs from 'fs';
import https from 'https';
const env = fs.readFileSync('.env', 'utf8');
const key = env.match(/FINNHUB_API_KEY=(.*)/)[1];
https.get('https://finnhub.io/api/v1/stock/metric?symbol=AAPL&metric=all', {
  headers: { 'X-Finnhub-Token': key },
}, (res) => {
  let data = '';
  res.on('data', d => data += d);
  res.on('end', () => {
     const j = JSON.parse(data);
     console.log('PE Basic TTM:', j.metric.peBasicExclExtraTTM);
     console.log('PE Excl Extra Annual:', j.metric.peExclExtraAnnual);
     console.log('Div Yield:', j.metric.dividendYieldIndicatedAnnual);
  });
});
