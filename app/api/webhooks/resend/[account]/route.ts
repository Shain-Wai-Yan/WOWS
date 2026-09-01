import { Resend, type WebhookEventPayload } from 'resend';
import { getWebhookSecret, recordResendWebhookEvent, type MailAccountId } from '@/lib/email/delivery';

export const runtime = 'nodejs';

const ACCOUNT_IDS = new Set<MailAccountId>(['email', 'e-mail']);

/**
 * Each Resend account points its signed webhook at this route with its own
 * secret. We intentionally read raw text; parsing JSON before verification
 * would alter the signed payload.
 */
export async function POST(request: Request, context: RouteContext<'/api/webhooks/resend/[account]'>) {
  const { account } = await context.params;
  if (!ACCOUNT_IDS.has(account as MailAccountId)) return Response.json({ error: 'Unknown mail account' }, { status: 404 });

  const secret = getWebhookSecret(account);
  if (!secret) return Response.json({ error: 'Webhook is not configured' }, { status: 503 });

  const id = request.headers.get('svix-id');
  const timestamp = request.headers.get('svix-timestamp');
  const signature = request.headers.get('svix-signature');
  if (!id || !timestamp || !signature) return Response.json({ error: 'Missing webhook signature' }, { status: 401 });

  let payload: WebhookEventPayload;
  try {
    payload = new Resend().webhooks.verify({
      payload: await request.text(),
      headers: { id, timestamp, signature },
      webhookSecret: secret,
    });
  } catch (error) {
    console.error('[resend-webhook] invalid signature', error);
    return Response.json({ error: 'Invalid webhook' }, { status: 401 });
  }

  try {
    await recordResendWebhookEvent(account as MailAccountId, id, payload);
    return Response.json({ received: true });
  } catch (error) {
    // A verified event that cannot be stored must be retried by Resend.
    console.error('[resend-webhook] could not persist event', error);
    return Response.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
