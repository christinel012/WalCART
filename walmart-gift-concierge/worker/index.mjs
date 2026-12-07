export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/api/concierge/refine") return openaiRefinement(request, env);
    if (path === "/api/concierge/settings") return providerSettings(request, env);
    if (path === "/api/concierge/gifts") {
      const key = await activeProviderKey(env, "serpapi");
      return key ? serpapiGifts(request, { SERPAPI_API_KEY: key }) : walmartGifts(request, env);
    }
    if (path === "/api/walmart/gifts") return walmartGifts(request, env);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const asset = Object.hasOwn(clientAssets, path) ? clientAssets[path] : null;
    if (!asset) return new Response("Not found", { status: 404 });
    const [contentType, body, binary] = asset;
    const content = request.method === "HEAD" ? null
      : binary ? Uint8Array.from(atob(body), character => character.charCodeAt(0)) : body;
    return new Response(content, {
      headers: {
        "content-type": contentType,
        "cache-control": "no-cache",
        "x-content-type-options": "nosniff"
      }
    });
  }
};
