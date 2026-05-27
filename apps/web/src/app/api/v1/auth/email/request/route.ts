/**
 * POST /api/v1/auth/email/request
 *
 * Spec: docs/03-spec.md §7.1.
 *
 * Issues a 6-digit code, sends via the configured EmailSender (Resend in
 * prod, ConsoleEmailSender in dev), and stores it in VerificationToken.
 *
 * Errors mapped to HTTP:
 *   - RateLimitError → 429 with retryAfterSec
 *   - ValidationError / Zod failure → 400
 *   - Email transport failure → 502
 *
 * NOTE: We always return success=true on the happy path even if the email
 * doesn't exist in our DB — magic-code flow upserts on verify, so visible
 * "user not found" responses would let attackers enumerate accounts.
 */
import { getMagicCodeService } from '@nebula/auth';
import { emailRequestRequestSchema, emailRequestResponseSchema } from '@nebula/shared/contracts';
import { NebulaError, RateLimitError } from '@nebula/shared/errors';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return badRequest('expected JSON body');
  }

  const parsed = emailRequestRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: 'SYSTEM.VALIDATION_FAILED', detail: parsed.error.flatten() } },
      { status: 400 },
    );
  }

  try {
    const result = await getMagicCodeService().issue(parsed.data.email);
    const responseBody = emailRequestResponseSchema.parse(result);
    return NextResponse.json(responseBody);
  } catch (err) {
    if (err instanceof RateLimitError) {
      const retryAfter = (err.meta.retryAfterSec as number | undefined) ?? 60;
      return NextResponse.json(
        { error: err.toJSON() },
        {
          status: 429,
          headers: { 'Retry-After': String(retryAfter) },
        },
      );
    }
    if (err instanceof NebulaError) {
      return NextResponse.json({ error: err.toJSON() }, { status: err.httpStatus });
    }
    // Email-transport / DB outage; do NOT leak details to the client.
    // eslint-disable-next-line no-console
    console.error('[auth.email.request] unexpected error', err);
    return NextResponse.json(
      { error: { code: 'SYSTEM.INTERNAL', message: 'failed to send code' } },
      { status: 502 },
    );
  }
}

function badRequest(message: string): NextResponse {
  return NextResponse.json(
    { error: { code: 'SYSTEM.VALIDATION_FAILED', message } },
    { status: 400 },
  );
}
