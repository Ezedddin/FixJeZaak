import 'dotenv/config';

/**
 * Central, provider-agnostic AI configuration. Everything downstream reads
 * the model name from here rather than hardcoding it, so bumping the model
 * (or swapping provider later) is a one-line change.
 */
export const env = {
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? '',
  // Two tiers: the stronger model writes the objection letters, case
  // assessments and contract work; the cheaper one handles intake, reading
  // documents, the chat assistant and conversation practice.
  anthropicModel: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
  anthropicModelFast: process.env.ANTHROPIC_MODEL_FAST || 'claude-haiku-5-5',
  port: Number(process.env.PORT) || 4000,
  corsOrigin: process.env.CORS_ORIGIN || '*',
  adminToken: process.env.ADMIN_TOKEN ?? '',
  // Who users authorize in a machtiging. Fill in the legal entity before
  // going live, e.g. MANDATE_AGENT_DETAILS="KvK 12345678, Straat 1, 1000 AA Amsterdam".
  mandateAgentName: process.env.MANDATE_AGENT_NAME || 'FixJeZaak',
  mandateAgentDetails: process.env.MANDATE_AGENT_DETAILS ?? '',
  // E-mail to the juristen via Resend (https://resend.com). Without a key
  // nothing is e-mailed; requests are still stored.
  resendApiKey: process.env.RESEND_API_KEY ?? '',
  // Must be an address on a domain verified in Resend.
  mailFrom: process.env.MAIL_FROM ?? '',
  // Who gets which e-mail: "jurist_hasan=hasan@x.nl,jurist_ezeddin=ezeddin@x.nl".
  // Filing requests go to all of them; a booking goes to the chosen jurist.
  juristEmails: process.env.JURIST_EMAILS ?? '',
};

if (!env.anthropicApiKey) {
  // eslint-disable-next-line no-console
  console.warn(
    '[env] ANTHROPIC_API_KEY is not set — agent endpoints will return a clear error until it is configured.',
  );
}

if (!env.resendApiKey || !env.mailFrom || !env.juristEmails) {
  // eslint-disable-next-line no-console
  console.warn(
    '[env] RESEND_API_KEY, MAIL_FROM or JURIST_EMAILS is not set — juristen are not e-mailed about new requests.',
  );
}
