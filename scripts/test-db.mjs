import 'dotenv/config';
import mongoose from 'mongoose';

async function pingDatabase(uri) {
  const start = performance.now();
  await mongoose.connect(uri, { bufferCommands: false });
  const latencyMs = Math.round(performance.now() - start);
  const { name, host } = mongoose.connection;
  return { name: name ?? 'unknown', host: host ?? 'unknown', latencyMs };
}

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('Missing MONGODB_URI in environment');
  process.exit(1);
}

try {
  const result = await pingDatabase(uri);
  console.log(`Connected — db=${result.name} host=${result.host} latency=${result.latencyMs}ms`);
  process.exitCode = 0;
} catch (error) {
  console.error('Database connection failed:', error);
  process.exitCode = 1;
} finally {
  await mongoose.connection.close().catch(() => {});
}
