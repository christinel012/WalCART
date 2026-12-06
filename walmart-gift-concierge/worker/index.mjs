export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/api/concierge/gifts") {
      return env.SERPAPI_API_KEY?.trim() ? serpapiGifts(request, env) : walmartGifts(request, env);
    }
    if (path === "/api/walmart/gifts") return walmartGifts(request, env);
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { allow: "GET, HEAD" } });
    }
    const asset = Object.hasOwn(clientAssets, path) ? clientAssets[path] : null;
    if (!asset) return new Response("Not found", { status: 404 });
    const [contentType, body] = asset;
    return new Response(request.method === "HEAD" ? null : body, {
      headers: {
        "content-type": contentType,
        "cache-control": "no-cache",
        "x-content-type-options": "nosniff"
      }
    });
  }
};
