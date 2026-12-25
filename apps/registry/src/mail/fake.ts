import type { MailMessage, Mailer } from "./index.ts";

/** Tests: records what would have been sent. `failWith` makes every send throw. */
export class FakeMailer implements Mailer {
  readonly sent: MailMessage[] = [];
  failWith: Error | null = null;

  async send(m: MailMessage): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push(m);
  }

  /** The first URL in the most recent message's text. */
  lastLink(): string | null {
    const last = this.sent[this.sent.length - 1];
    return last?.text.match(/https?:\/\/\S+/)?.[0] ?? null;
  }
}
