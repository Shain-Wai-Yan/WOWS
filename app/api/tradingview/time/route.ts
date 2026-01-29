import { NextResponse } from 'next/server';

export async function GET() {
  const now = Math.floor(Date.now() / 1000);
  return NextResponse.json(now);
}
