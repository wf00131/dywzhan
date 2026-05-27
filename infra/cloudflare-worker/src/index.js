/**
 * Nebula Cinema · Cloudflare Worker (m3u8 / ts proxy + HMAC verification)
 *
 * P1 status: PLACEHOLDER. The full implementation per docs/03-spec.md §6.3
 * lands in P7. This stub returns a clear status payload so the route is
 * reachable in dev and the deployment pipeline (wrangler) is exercised.
 *
 * Real responsibilities (P7):
 *   - HMAC-SHA256 token verification (secret + url + expiresAt + sessionId)
 *   - m3u8 upstream fetch + rewrite of inner ts URLs to point back at /ts
 *   - ts pass-through with CF edge cache (max-age=3600)
 *   - referer / user-agent header injection per Collector configuration
 *   - rate limiting per sessionId
 */

export default {
  async fetch(req, _env, _ctx) {
    const url = new URL(req.url);

    return new Response(
      JSON.stringify({
        service: 'nebula-proxy',
        status: 'placeholder',
        path: url.pathname,
        message:
          'Real m3u8/ts proxy lands in P7 (see docs/03-spec.md §6.3 and docs/06-player-integration.md).',
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        },
      },
    );
  },
};
