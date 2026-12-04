import { pathToFileURL } from 'node:url';

export const secretGroups = {
  INNGEST: ['INNGEST_EVENT_KEY', 'INNGEST_SIGNING_KEY'],
  PERSISTENCE: ['MONGODB_URI', 'TURSO_DATABASE_URL', 'TURSO_AUTH_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'],
  MARKET: ['FINNHUB_API_KEY', 'GEMINI_API_KEY', 'NEWS_AI_API_KEY'],
  EMAIL: ['RESEND_EMAIL_API_KEY', 'RESEND_EMAIL_WEBHOOK_SECRET', 'RESEND_E_MAIL_API_KEY', 'RESEND_E_MAIL_WEBHOOK_SECRET'],
  INTERNAL: ['BOT_API_KEY', 'BETTER_AUTH_SECRET'],
  OBSERVABILITY: ['OBSERVABILITY_PSEUDONYM_KEY'],
};

export const optionalSecretGroups = {
  PERSISTENCE: ['MACRO_R2_ACCESS_KEY_ID', 'MACRO_R2_SECRET_ACCESS_KEY'],
};

/** @param {Record<string, string|undefined>} [env] */
export function loadSecretBundles(env = process.env) {
  const values = {};
  for (const [group, required] of Object.entries(secretGroups)) {
    const raw = env[`WOWS_SECRET_${group}`];
    if (!raw) continue;
    let data;
    try { data = JSON.parse(raw); } catch { throw new Error(`Invalid ${group} secret bundle`); }
    const optional = optionalSecretGroups[group] ?? [];
    const allowed = [...required, ...optional];
    if (!data || Array.isArray(data) || typeof data !== 'object'
      || Object.keys(data).some(key => !allowed.includes(key))
      || required.some(key => typeof data[key] !== 'string' || !data[key])
      || optional.some(key => key in data && (typeof data[key] !== 'string' || !data[key]))) {
      throw new Error(`Invalid ${group} secret bundle fields`);
    }
    for (const key of allowed) {
      if (data[key] === undefined) continue;
      if (env[key] && env[key] !== data[key]) throw new Error(`Conflicting ${group} secret configuration`);
      values[key] = data[key];
    }
  }
  Object.assign(env, values);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    loadSecretBundles();
    // The generated bundle is checked by the image tests, not inferred by tsc.
    const entry = './dist/index.mjs';
    const { runCli } = await import(entry);
    await runCli();
  } catch {
    console.error('[inngest-worker] Startup failed; inspect configuration without displaying secret values');
    process.exitCode = 1;
  }
}
