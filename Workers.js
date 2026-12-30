
const ALLOWED_ORIGIN = "https://dev-toolbox.techpotter4.workers.dev";
const UPSTREAM = "https://speed.cloudflare.com";

const MAX_DOWNLOAD_BYTES = 250_000_000;
const MAX_UPLOAD_BYTES = 50_000_000;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Timing-Allow-Origin": "*",
    "Vary": "Origin"
  };
}

function jsonResponse(data, status, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...headers
    }
  });
}

function validByteCount(url, maximum) {
  const value = url.searchParams.get("bytes");

  if (!value || !/^\d+$/.test(value)) return null;

  const bytes = Number(value);

  if (
    !Number.isSafeInteger(bytes) ||
    bytes < 1 ||
    bytes > maximum
  ) {
    return null;
  }

  return bytes;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin && origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    const corsOrigin = origin || ALLOWED_ORIGIN;
    const headers = corsHeaders(corsOrigin);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResponse({
        status: "online",
        service: "DevToolsBox Speed Test Proxy"
      }, 200, headers);
    }

    if (url.pathname !== "/__down" && url.pathname !== "/__up") {
      return jsonResponse({
        error: "Endpoint not found"
      }, 404, headers);
    }

    const isDownload = url.pathname === "/__down";

    if (
      (isDownload && request.method !== "GET") ||
      (!isDownload && request.method !== "POST")
    ) {
      return jsonResponse({
        error: "Method not allowed"
      }, 405, headers);
    }

    const bytes = validByteCount(
      url,
      isDownload ? MAX_DOWNLOAD_BYTES : MAX_UPLOAD_BYTES
    );

    if (!bytes) {
      return jsonResponse({
        error: "Invalid or missing byte count"
      }, 400, headers);
    }

    const upstreamUrl = new URL(url.pathname, UPSTREAM);
    upstreamUrl.search = url.search;

    try {
      const upstreamResponse = await fetch(upstreamUrl.toString(), {
        method: request.method,
        headers: request.headers,
        body: isDownload ? undefined : request.body
      });

      const responseHeaders = new Headers(upstreamResponse.headers);

      for (const [key, value] of Object.entries(headers)) {
        responseHeaders.set(key, value);
      }

      return new Response(upstreamResponse.body, {
        status: upstreamResponse.status,
        statusText: upstreamResponse.statusText,
        headers: responseHeaders
      });

    } catch (error) {
      return jsonResponse({
        error: "Speed test upstream request failed"
      }, 502, headers);
    }
  }
};
