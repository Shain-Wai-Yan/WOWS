import TradingViewWidget from '@/components/TradingViewWidget';

const TestTradingView = () => {
  const scriptUrl = '/charting_library/charting_library.standalone.js';

  const config = {
    symbol: 'AAPL',
    interval: 'D',
    timezone: 'Etc/UTC',
    container_id: 'tv_test_container',
    datafeedUrl: '/api/tradingview',
    library_path: '/charting_library/',
    fullscreen: false,
    autosize: true,
    studies_overrides: {},
  };

  return (
    <div className="p-6">
      <h2 className="text-xl font-semibold mb-4">TradingView Test Page</h2>
      <TradingViewWidget
        scriptUrl={scriptUrl}
        config={config}
        height={600}
        className="h-[600px]"
      />
    </div>
  );
};

export default TestTradingView;
