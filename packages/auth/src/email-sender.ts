/**
 * Email sender abstraction.
 *
 * Production binding lives at app boot time:
 *   - Vercel BFF — uses Resend (`apps/web/src/server/email.ts`)
 *   - Local dev  — `ConsoleEmailSender` writes to logs
 *
 * The auth package never imports a concrete sender; the consumer injects one
 * via `MagicCodeService` config. This keeps @nebula/auth runtime-agnostic
 * (Edge / Node / browser tests).
 */
export interface EmailSender {
  send(input: EmailMessage): Promise<EmailSendResult>;
}

export interface EmailMessage {
  to: string;
  subject: string;
  /** Plaintext body (always present). */
  text: string;
  /** Optional HTML body. */
  html?: string;
}

export interface EmailSendResult {
  /** Provider message id (Resend / SES / etc). */
  id?: string;
  /** True if the provider accepted the message. */
  ok: boolean;
}

/**
 * Dev-friendly sender: prints to stdout, succeeds, and remembers the last
 * message so tests can introspect.
 */
export class ConsoleEmailSender implements EmailSender {
  public last?: EmailMessage;

  async send(message: EmailMessage): Promise<EmailSendResult> {
    this.last = message;
    // Surface the magic code in the dev console so testing without a real
    // mailbox is one tail away.
    // eslint-disable-next-line no-console
    console.log(
      `[email] to=${message.to} subject="${message.subject}"\n--- body ---\n${message.text}\n--- end ---`,
    );
    return { ok: true, id: `console-${Date.now()}` };
  }
}
