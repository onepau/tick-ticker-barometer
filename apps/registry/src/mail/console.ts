import type { MailMessage, Mailer } from "./index.ts";

/** Local development: prints the message (and so the sign-in link) instead of sending it. */
export class ConsoleMailer implements Mailer {
  async send(m: MailMessage): Promise<void> {
    console.log(`\n--- mail to ${m.to} ---\nSubject: ${m.subject}\n\n${m.text}\n--- end mail ---\n`);
  }
}
