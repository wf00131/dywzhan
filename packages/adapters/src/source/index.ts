/**
 * @nebula/adapters/source — the SourceAdapter family.
 *
 * Public surface:
 *   - types: SourceAdapter, RawVod, RawSourceLine, RawEpisode, AdapterCtx, ListParams,
 *     RawListPage, RawCategory, HealthReport, CollectProtocolLiteral
 *   - JsonV10Adapter (the only MVP impl) + V10HttpError / V10ProtocolError
 *   - protocolRegistry / pickAdapter
 *   - parse helpers (buildUrl / parsePlayLines / parseYear / stripHtml / looksLikeNeedParse)
 *
 * Spec: docs/05-collector-integration.md.
 */

export * from './types.js';
export * from './registry.js';
export { JsonV10Adapter, V10HttpError, V10ProtocolError } from './v10-json/index.js';
export type { V10Row } from './v10-json/index.js';
export {
  buildUrl,
  looksLikeNeedParse,
  parsePlayLines,
  parseYear,
  stripHtml,
} from './v10-json/parse.js';
