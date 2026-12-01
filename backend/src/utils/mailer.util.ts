/**
 * Sends email over HTTPS (Render's free plan blocks outgoing SMTP). Two ways, both optional:
 *
 * 1. Brevo's HTTP API (https://www.brevo.com), the main one: 300 emails/day on the free plan
 *      BREVO_API_KEY  - Brevo → SMTP & API → API keys (starts with "xkeysib-")
 *      MAIL_FROM      - the sender address, verified in Brevo → Senders, domains & dedicated IPs
 *
 * 2. Gmail via Google Apps Script (backend/scripts/gmail-mailer.gs), ~100 emails/day on free Gmail
 *      GMAIL_SCRIPT_URL     - the script's Web app URL (ends in /exec)
 *      GMAIL_SCRIPT_SECRET  - same value as the script's SECRET property
 *
 * With both set, Brevo is tried first and Gmail takes over if Brevo fails (e.g. its daily limit is
 * used up), so a sign-up code still arrives. MAIL_FROM_NAME (optional) sets the sender name,
 * default "Cinephile". With neither configured outside production, the email is printed to the
 * server log so sign-up can still be tested locally.
 *
 * Check the setup with: npx tsx scripts/send-test-email.ts you@example.com
 */
interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

const fromName = () => process.env.MAIL_FROM_NAME || 'Cinephile';

const sendWithGmailScript = async (url: string, secret: string, { to, subject, html, text }: Email) => {
  // Apps Script answers a POST with a redirect to the result; fetch follows it
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ secret, to, subject, html, text, fromName: fromName() }),
  });
  const raw = await response.text();
  let result: { ok?: boolean; error?: string } = {};
  try {
    result = JSON.parse(raw);
  } catch {
    // An HTML page here usually means the deployment isn't set to "Anyone" or the URL is wrong
    throw new Error(`Gmail script returned ${response.status} (not JSON): ${raw.slice(0, 200)}`);
  }
  if (!response.ok || !result.ok) {
    throw new Error(`Gmail script error: ${result.error || response.status}`);
  }
};

const sendWithBrevo = async (apiKey: string, from: string, { to, subject, html, text }: Email) => {
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': apiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { email: from, name: fromName() },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    // The usual setup mistakes, spelled out
    const hint =
      response.status === 401 ? ' (BREVO_API_KEY is wrong, or this server’s IP is blocked under Brevo → Security → Authorised IPs)'
      : /sender/i.test(detail) ? ` (MAIL_FROM "${from}" isn’t a verified sender in Brevo)`
      : response.status === 402 || /credit|limit/i.test(detail) ? ' (Brevo’s sending limit is used up for now)'
      : '';
    throw new Error(`Brevo responded ${response.status}${hint}: ${detail.slice(0, 300)}`);
  }
};

/** Which senders are set up, in the order they're tried */
export const configuredSenders = () => {
  const { GMAIL_SCRIPT_URL, GMAIL_SCRIPT_SECRET, BREVO_API_KEY, MAIL_FROM } = process.env;
  const senders: { name: string; send: (email: Email) => Promise<void> }[] = [];
  if (BREVO_API_KEY && MAIL_FROM) senders.push({ name: 'Brevo', send: (email) => sendWithBrevo(BREVO_API_KEY, MAIL_FROM, email) });
  if (GMAIL_SCRIPT_URL && GMAIL_SCRIPT_SECRET) {
    senders.push({ name: 'Gmail script', send: (email) => sendWithGmailScript(GMAIL_SCRIPT_URL, GMAIL_SCRIPT_SECRET, email) });
  }
  return senders;
};

export const sendEmail = async (email: Email) => {
  const senders = configuredSenders();

  if (senders.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Email sending is not configured (set BREVO_API_KEY/MAIL_FROM or GMAIL_SCRIPT_URL/GMAIL_SCRIPT_SECRET)');
    }
    console.log(`
[mailer] Email not configured, printing instead
To: ${email.to}
Subject: ${email.subject}
${email.text}
`);
    return;
  }

  let lastError: unknown;
  for (const [i, sender] of senders.entries()) {
    try {
      await sender.send(email);
      return;
    } catch (error) {
      lastError = error;
      const next = senders[i + 1];
      console.error(`[mailer] ${sender.name} failed${next ? `, trying ${next.name}` : ''}:`, error instanceof Error ? error.message : error);
    }
  }
  throw lastError;
};
