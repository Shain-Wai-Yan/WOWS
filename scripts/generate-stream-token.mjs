import { createHmac } from 'node:crypto';

const secret = process.env.STREAM_WORKER_TOKEN_SECRET;
if (!secret) {
  console.error('Set STREAM_WORKER_TOKEN_SECRET before running this script.');
  process.exit(1);
}

const payload = 'wows-stream-v1';
const signature = createHmac('sha256', secret).update(payload).digest('base64url');
console.log(`${payload}.${signature}`);
