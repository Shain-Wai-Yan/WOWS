import { NextRequest } from 'next/server';
import { GET as getBotPositions } from '../route.ts';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return getBotPositions(req);
}
