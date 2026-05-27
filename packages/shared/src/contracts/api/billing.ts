/**
 * Billing API contracts (spec §7.3).
 *
 * Endpoints:
 *   POST /api/v1/billing/checkout       { planId, channel }   → { checkoutUrl }
 *   POST /api/v1/billing/redeem         { code }              → { subscription }
 *   POST /api/v1/billing/webhook/stripe (raw body verified by Stripe-Signature)
 *   POST /api/v1/billing/webhook/paypal (verified by PayPal IPN)
 *   GET  /api/v1/billing/plans                                → Plan[]
 *   GET  /api/v1/billing/subscription                         → CurrentSubscription | null
 */
import { z } from 'zod';

import { cuidSchema } from './common.js';

export const planFeaturesSchema = z.object({
  adFree: z.boolean(),
  maxQuality: z.enum(['720p', '1080p', '4k', 'dolby']),
  maxDevices: z.number().int().positive(),
  offlineDownload: z.boolean(),
  preRollSkip: z.boolean(),
  danmakuPrivilege: z.boolean(),
  earlyAccess: z.boolean(),
  exclusiveBadge: z.string().optional(),
  customNotes: z.string().optional(),
});

export const planSchema = z.object({
  id: cuidSchema,
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  /** Decimal serialized as string. */
  priceUSD: z.string(),
  priceCNY: z.string().nullable(),
  durationDays: z.number().int().nonnegative(),
  features: planFeaturesSchema,
  isDefault: z.boolean(),
  order: z.number().int(),
});

export const listPlansResponseSchema = z.object({ items: z.array(planSchema) });

export const payChannelSchema = z.enum(['STRIPE', 'PAYPAL', 'REDEEM_CODE']);

export const checkoutRequestSchema = z.object({
  planId: cuidSchema,
  channel: payChannelSchema,
  successUrl: z.string().url().optional(),
  cancelUrl: z.string().url().optional(),
});

export const checkoutResponseSchema = z.object({
  checkoutUrl: z.string().url(),
  /** External order id (stripe session_id / paypal order_id). */
  externalId: z.string(),
});

export const redeemRequestSchema = z.object({
  code: z.string().regex(/^NB(?:-[A-Z0-9]+){2,3}$/i, 'invalid redeem code format'),
});

export const subStatusSchema = z.enum(['ACTIVE', 'EXPIRED', 'CANCELLED', 'PENDING']);

export const subscriptionSchema = z.object({
  id: cuidSchema,
  plan: planSchema,
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable(),
  status: subStatusSchema,
  source: z.enum(['STRIPE', 'PAYPAL', 'REDEEM_CODE', 'GIFT', 'MANUAL']),
  autoRenew: z.boolean(),
});

export const redeemResponseSchema = z.object({
  subscription: subscriptionSchema,
});

export const currentSubscriptionResponseSchema = z.object({
  subscription: subscriptionSchema.nullable(),
});

/** Generic webhook ack — actual processing happens server-side. */
export const webhookAckSchema = z.object({ received: z.literal(true) });
