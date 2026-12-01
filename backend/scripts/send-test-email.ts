/**
 * Sends a test email through each configured sender (Brevo, then the Gmail script) on its own,
 * so you can see which ones work.
 *
 *   npx tsx scripts/send-test-email.ts you@example.com
 */
import 'dotenv/config';
import { configuredSenders } from '../src/utils/mailer.util';

(async () => {
  const to = process.argv[2];
  if (!to) {
    console.error('Usage: npx tsx scripts/send-test-email.ts you@example.com');
    process.exit(1);
  }
  const senders = configuredSenders();
  if (senders.length === 0) {
    console.error('No email sender is configured. Set BREVO_API_KEY and MAIL_FROM in backend/.env.');
    process.exit(1);
  }
  let failed = 0;
  for (const sender of senders) {
    try {
      await sender.send({
        to,
        subject: `Cinephile test email (${sender.name})`,
        text: `This test email was sent through ${sender.name}. If you can read it, it works.`,
        html: `<p>This test email was sent through <b>${sender.name}</b>. If you can read it, it works.</p>`,
      });
      console.log(`✓ ${sender.name}: sent to ${to}`);
    } catch (error) {
      failed++;
      console.error(`✗ ${sender.name}: ${error instanceof Error ? error.message : error}`);
    }
  }
  process.exit(failed ? 1 : 0);
})();
