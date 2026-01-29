import { NextResponse } from 'next/server';

export async function GET() {
  const config = {
    supported_resolutions: ['1','5','15','30','60','D','W','M'],
    supports_search: true,
    supports_group_request: false,
    supports_marks: false,
    exchanges: [
      { value: 'NASDAQ', name: 'NASDAQ', desc: '' },
      { value: 'NYSE', name: 'NYSE', desc: '' },
      { value: 'BINANCE', name: 'BINANCE', desc: '' }
    ],
    supports_time: true
  };

  return NextResponse.json(config);
}
