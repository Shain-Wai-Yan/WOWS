// Keep the Vercel endpoint available throughout the telemetry cutover.
export const dynamic = 'force-dynamic';
export { postBotTelemetry as POST, getBotTelemetry as GET } from '../../../../../lib/bot-trading/telemetry.ts';
export type { BotTelemetryInput } from '../../../../../lib/bot-trading/telemetry.ts';
