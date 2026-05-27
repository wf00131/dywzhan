/**
 * Protocol registry — picks an adapter implementation by `Collector.protocol`.
 *
 * Adding a new protocol:
 *   1. Implement SourceAdapter under packages/adapters/src/source/<name>/.
 *   2. Register here.
 *   3. Add the enum value in prisma/schema.prisma (additive only).
 */

import type { CollectProtocolLiteral, SourceAdapter } from './types.js';
import { JsonV10Adapter } from './v10-json/index.js';

export type AdapterFactory = (onWarn?: (msg: string) => void) => SourceAdapter;

export const protocolRegistry: Record<CollectProtocolLiteral, AdapterFactory> = {
  V10_JSON: (onWarn) => new JsonV10Adapter(onWarn),
  V10_XML: () => {
    throw new Error('V10_XML adapter not implemented yet (reserved for future)');
  },
  CUSTOM: () => {
    throw new Error('CUSTOM adapter not implemented yet (reserved for future)');
  },
};

/** Convenience pick — used by the collector worker. */
export function pickAdapter(
  protocol: CollectProtocolLiteral,
  onWarn?: (msg: string) => void,
): SourceAdapter {
  const factory = protocolRegistry[protocol];
  if (!factory) throw new Error(`unknown protocol: ${protocol}`);
  return factory(onWarn);
}
