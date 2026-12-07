const providerEnvironment = { serpapi: "SERPAPI_API_KEY", openai: "OPENAI_API_KEY" };
const providerKeyPatterns = { serpapi: /^[a-f0-9]{64}$/i, openai: /^sk-[A-Za-z0-9_-]{20,500}$/ };
const providerEncoder = new TextEncoder();
const providerDecoder = new TextDecoder();

const bytesToBase64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const base64ToBytes = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));

function providerResponse(body, status = 200, headers = {}) {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}

async function encryptionKey(env) {
  return crypto.subtle.importKey("raw", base64ToBytes(env.CONCIERGE_SETTINGS_KEY), "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function activeProviderKey(env, provider) {
  const fallback = env[providerEnvironment[provider]]?.trim();
  if (!env.DB || !env.CONCIERGE_SETTINGS_KEY) return fallback;
  try {
    const row = await env.DB.prepare("SELECT iv, ciphertext FROM concierge_provider_settings WHERE provider = ?").bind(provider).first();
    if (!row) return fallback;
    const decoded = await crypto.subtle.decrypt({
      name: "AES-GCM", iv: base64ToBytes(row.iv), additionalData: providerEncoder.encode(provider)
    }, await encryptionKey(env), base64ToBytes(row.ciphertext));
    return providerDecoder.decode(decoded);
  } catch {
    console.warn("Gift Concierge provider override could not be read", { provider });
    return fallback;
  }
}

async function providerStatus(env) {
  const { results } = await env.DB.prepare("SELECT provider FROM concierge_provider_settings").all();
  const overrides = new Set(results.map(row => row.provider));
  return Object.fromEntries(Object.entries(providerEnvironment).map(([provider, envKey]) =>
    [provider, overrides.has(provider) ? "settings" : env[envKey]?.trim() ? "site" : "missing"]));
}

export async function providerSettings(request, env) {
  if (!["GET", "POST"].includes(request.method)) {
    return providerResponse({ code: "METHOD_NOT_ALLOWED" }, 405, { allow: "GET, POST" });
  }
  const email = request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if (!email) return providerResponse({ code: "SIGN_IN_REQUIRED" }, 401);
  if (!request.headers.get("oai-authenticated-user-id") || email !== env.CONCIERGE_ADMIN_EMAIL?.trim().toLowerCase()) {
    return providerResponse({ code: "OWNER_REQUIRED" }, 403);
  }
  if (request.method === "POST" && request.headers.get("origin") !== new URL(request.url).origin) {
    return providerResponse({ code: "FORBIDDEN" }, 403);
  }
  if (!env.DB || !env.CONCIERGE_SETTINGS_KEY) return providerResponse({ code: "SETTINGS_UNAVAILABLE" }, 503);

  try {
    if (request.method === "GET") return providerResponse(await providerStatus(env));
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "") ||
        Number(request.headers.get("content-length")) > 2048) {
      return providerResponse({ code: "INVALID_KEYS" }, 400);
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) return providerResponse({ code: "INVALID_KEYS" }, 400);
    const entries = Object.entries(body);
    if (!entries.length || entries.some(([provider, value]) => !Object.hasOwn(providerKeyPatterns, provider) ||
        typeof value !== "string" || !providerKeyPatterns[provider].test(value.trim()))) {
      return providerResponse({ code: "INVALID_KEYS" }, 400);
    }

    const key = await encryptionKey(env);
    const statements = await Promise.all(entries.map(async ([provider, value]) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ciphertext = await crypto.subtle.encrypt({
        name: "AES-GCM", iv, additionalData: providerEncoder.encode(provider)
      }, key, providerEncoder.encode(value.trim()));
      return env.DB.prepare(`INSERT INTO concierge_provider_settings (provider, iv, ciphertext) VALUES (?, ?, ?)
        ON CONFLICT(provider) DO UPDATE SET iv = excluded.iv, ciphertext = excluded.ciphertext`)
        .bind(provider, bytesToBase64(iv), bytesToBase64(ciphertext));
    }));
    await env.DB.batch(statements);
    return providerResponse(await providerStatus(env));
  } catch {
    console.warn("Gift Concierge key settings could not be accessed");
    return providerResponse({ code: "SETTINGS_UNAVAILABLE" }, 503);
  }
}
