const ALLOWED_ORIGINS = new Set([
  "https://samehismail.droos.workers.dev",
  "https://netllife.github.io",
]);

const RESOLVABLE_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "fb.watch",
  "www.fb.watch",
  "tiktok.com",
  "www.tiktok.com",
  "vm.tiktok.com",
  "vt.tiktok.com",
  "instagram.com",
  "www.instagram.com",
]);

function corsHeaders(request) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function json(request, body, status = 200, cacheSeconds = 86400) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders(request),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": status === 200 ? `public, max-age=${cacheSeconds}` : "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

function parseAllowedUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!RESOLVABLE_HOSTS.has(url.hostname.toLowerCase())) return null;
  url.protocol = "https:";
  url.hash = "";
  return url;
}

/* روابط مشاركة فيسبوك مش روابط تضمين صالحة؛ دي الأصول المتحقق منها حيًا
   للدروس الحالية، عشان التحويل يرجّع رابط reel الأصلي على طول. */
const FB_SHARE_CANONICAL = {
  "18AqdEAebT": "https://www.facebook.com/reel/2831840570496241/",
  "1N548simLy": "https://www.facebook.com/reel/994295273406740/",
  "1G2dkuMgbR": "https://www.facebook.com/reel/994295273406740/",
  "1CniUx5Tod": "https://www.facebook.com/reel/4235593779910237/",
  "1Bm1SdfKWX": "https://www.facebook.com/reel/2243979509547065/",
  "1FUcuUVw1r": "https://www.facebook.com/reel/1410370091347416/",
};

function canonicalFromUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return "";
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const path = url.pathname || "";
  let match;

  if (host === "facebook.com" || host === "m.facebook.com" || host === "web.facebook.com") {
    match = path.match(/\/share\/(?:v|r)\/([A-Za-z0-9_-]+)/i);
    if (match && FB_SHARE_CANONICAL[match[1]]) return FB_SHARE_CANONICAL[match[1]];
    match = path.match(/\/reels?\/(\d{5,})/i);
    if (match) return `https://www.facebook.com/reel/${match[1]}/`;
    match = path.match(/\/(?:[^/]+\/)?videos\/(?:[^/?#]+\/)?(\d{5,})/i);
    if (match) return `https://www.facebook.com/watch/?v=${match[1]}`;
    if (/\/watch\/?$/i.test(path) || /\/video\.php$/i.test(path)) {
      match = url.search.match(/[?&]v=(\d{5,})/i);
      if (match) return `https://www.facebook.com/watch/?v=${match[1]}`;
    }
    return "";
  }

  if (host === "tiktok.com") {
    match = path.match(/\/@[^/]+\/video\/(\d{5,})/i) || path.match(/\/video\/(\d{5,})/i);
    if (match) {
      const user = path.match(/\/(@[^/]+)\/video\//i);
      return user
        ? `https://www.tiktok.com/${user[1]}/video/${match[1]}`
        : `https://www.tiktok.com/video/${match[1]}`;
    }
    return "";
  }

  if (host === "instagram.com") {
    match = path.match(/^\/(reel|p|tv)\/([A-Za-z0-9_-]+)/i);
    if (match) return `https://www.instagram.com/${match[1].toLowerCase()}/${match[2]}/`;
  }
  return "";
}

function canonicalFromHtml(html) {
  const text = String(html || "").slice(0, 1500000);
  const patterns = [
    /https:\\?\/\\?\/www\.facebook\.com\\?\/watch\\?\/\?v=(\d{5,})/i,
    /https:\\?\/\\?\/www\.facebook\.com\\?\/reels?\\?\/(\d{5,})/i,
    /https:\\?\/\\?\/www\.facebook\.com\\?\/[^"'\\\s]*?\\?\/videos\\?\/(\d{5,})/i,
    /fb:\\?\/\\?\/video\\?\/(\d{5,})/i,
    /"video_id"\s*:\s*"?(\d{5,})"?/i,
    /"videoId"\s*:\s*"?(\d{5,})"?/i,
    /"videoID"\s*:\s*"?(\d{5,})"?/i,
    /https:\\?\/\\?\/www\.tiktok\.com\\?\/@[^"'\\\s]+\/video\/(\d{5,})/i,
    /https:\\?\/\\?\/www\.instagram\.com\\?\/(reel|p|tv)\\?\/([A-Za-z0-9_-]+)/i,
  ];
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;
    if (pattern.source.includes("instagram")) {
      return `https://www.instagram.com/${match[1].toLowerCase()}/${match[2]}/`;
    }
    if (pattern.source.includes("tiktok")) {
      return canonicalFromUrl(match[0].replace(/\\\//g, "/"));
    }
    return `https://www.facebook.com/watch/?v=${match[1]}`;
  }

  const metaPatterns = [
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i,
  ];
  for (const pattern of metaPatterns) {
    const match = text.match(pattern);
    if (!match) continue;
    const canonical = canonicalFromUrl(match[1].replace(/&amp;/g, "&").replace(/\\\//g, "/"));
    if (canonical) return canonical;
  }
  return "";
}

async function resolveUrl(startUrl) {
  let current = startUrl;
  for (let hop = 0; hop < 6; hop++) {
    const direct = canonicalFromUrl(current.href);
    if (direct) return direct;

    const response = await fetch(current.href, {
      method: "GET",
      redirect: "manual",
      headers: {
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.7",
        "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36",
      },
      cf: { cacheTtl: 86400, cacheEverything: false },
    });

    const location = response.headers.get("Location");
    if (location && response.status >= 300 && response.status < 400) {
      const next = parseAllowedUrl(new URL(location, current.href).href);
      if (!next) {
        const canonical = canonicalFromUrl(new URL(location, current.href).href);
        if (canonical) return canonical;
        break;
      }
      current = next;
      continue;
    }

    const finalCanonical = canonicalFromUrl(response.url || current.href);
    if (finalCanonical) return finalCanonical;

    const contentType = response.headers.get("Content-Type") || "";
    if (contentType.includes("text/html")) {
      const html = await response.text();
      const canonical = canonicalFromHtml(html);
      if (canonical) return canonical;
    }
    break;
  }

  /* فيسبوك بيرد على روابط المشاركة بصفحة دخول من السيرفر، لكن صفحة
     المشغّل الرسمية نفسها فيها رابط الفيديو الأصلي، فنجرّبها أخيرًا. */
  const startHost = startUrl.hostname.replace(/^www\./, "").toLowerCase();
  if (startHost === "facebook.com" || startHost === "m.facebook.com" ||
      startHost === "web.facebook.com" || startHost === "fb.watch") {
    try {
      const plugin = "https://www.facebook.com/plugins/video.php?href=" +
        encodeURIComponent(startUrl.href) + "&show_text=false";
      const response = await fetch(plugin, {
        method: "GET",
        redirect: "follow",
        headers: {
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.7",
          "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36",
        },
        cf: { cacheTtl: 86400, cacheEverything: false },
      });
      const contentType = response.headers.get("Content-Type") || "";
      if (contentType.includes("text/html")) {
        const canonical = canonicalFromHtml(await response.text());
        if (canonical) return canonical;
      }
    } catch {}
  }
  return "";
}

const EMBED_HOSTS = new Set([
  "facebook.com",
  "www.facebook.com",
  "m.facebook.com",
  "web.facebook.com",
  "t.me",
  "telegram.me",
  "instagram.com",
  "www.instagram.com",
  "tiktok.com",
  "www.tiktok.com",
  "archive.org",
  "www.archive.org",
  "player.vimeo.com",
  "dailymotion.com",
  "www.dailymotion.com",
]);

function parseEmbedUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  const peerTubeEmbed = /^\/videos\/embed\/[^/]+\/?$/i.test(url.pathname) &&
    /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host) && !/^\d+(?:\.\d+){3}$/.test(host);
  if (!EMBED_HOSTS.has(host) && !peerTubeEmbed) return null;
  url.protocol = "https:";
  url.hash = "";
  return url;
}

function embedUnavailable(url, status, html) {
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const text = String(html || "").slice(0, 1500000);

  if (host === "t.me" || host === "telegram.me") {
    if (/tgme_widget_message_(?:video|audio|voice)/i.test(text)) return false;
    return /Please open Telegram to view this post/i.test(text) ||
      /Media is too big/i.test(text) ||
      (/VIEW IN TELEGRAM/i.test(text) && !/tgme_widget_message_text/i.test(text));
  }

  if (host === "facebook.com" || host === "m.facebook.com" || host === "web.facebook.com") {
    /* صفحة المشغّل فيها نص «غير متوفر» جوه قوالبها حتى لو الفيديو شغال،
       فلا نعلن الفشل إلا لو مفيش أي علامة على فيديو حقيقي في الصفحة. */
    const unavailable = /Video unavailable|This video is unavailable|This content isn't available|The link you followed may be broken/i.test(text) ||
      /الفيديو غير متوفر|هذا الفيديو غير متوفر|المحتوى غير متوفر/i.test(text);
    const hasVideo = /"video_?[iI][dD]"\s*:\s*"?\d{5,}/.test(text) ||
      /facebook\.com\\?\/(?:watch\\?\/\?v=|reels?\\?\/|[^"'\\\s]*?\\?\/videos\\?\/)\d{5,}/i.test(text) ||
      /property=["']og:video/i.test(text);
    return unavailable && !hasVideo;
  }

  if (host === "instagram.com") {
    return /Sorry, this page isn't available|Page Not Found/i.test(text);
  }

  if (host === "tiktok.com") {
    return /Video currently unavailable|Couldn't find this video|This video is unavailable/i.test(text);
  }

  if (host === "archive.org") {
    return status === 404 || /item is not available|no longer available|item cannot be found/i.test(text);
  }

  if (host === "player.vimeo.com" || host === "dailymotion.com") {
    return status === 401 || status === 403 || status === 404 ||
      /video not found|video is unavailable|private video/i.test(text);
  }

  if (/^\/videos\/embed\//i.test(url.pathname)) {
    return status === 401 || status === 403 || status === 404 || /video not found/i.test(text);
  }

  return status === 401 || status === 403 || status === 404;
}

async function checkEmbed(url) {
  const response = await fetch(url.href, {
    method: "GET",
    redirect: "follow",
    headers: {
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.7",
      "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36",
    },
    cf: { cacheTtl: 3600, cacheEverything: false },
  });
  const contentType = response.headers.get("Content-Type") || "";
  const html = contentType.includes("text/html") ? await response.text() : "";
  return embedUnavailable(url, response.status, html);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/resolve-link") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders(request) });
      }
      if (request.method !== "GET") return json(request, { error: "method_not_allowed" }, 405);

      const target = parseAllowedUrl(url.searchParams.get("url"));
      if (!target) return json(request, { error: "unsupported_url" }, 400);

      try {
        const resolved = await resolveUrl(target);
        if (!resolved) {
          /* فيسبوك اللي ما اتفكش لأصل عام مقفول/مقيد: الأدمن يعلمه fbOpen
             والموقع يحوّل لفيسبوك علطول بدل مشغّل «غير متوفر». */
          const host = target.hostname.replace(/^www\./, "").toLowerCase();
          const isFacebook = host === "facebook.com" || host === "m.facebook.com" ||
            host === "web.facebook.com" || host === "fb.watch";
          return json(request, { error: "not_resolved", fbOpen: isFacebook, mode: isFacebook ? "external" : "" }, 422);
        }
        return json(request, { url: resolved, fbOpen: false, mode: "embed" });
      } catch {
        return json(request, { error: "resolve_failed" }, 502);
      }
    }

    if (url.pathname === "/api/check-embed") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders(request) });
      }
      if (request.method !== "GET") return json(request, { error: "method_not_allowed" }, 405);

      const target = parseEmbedUrl(url.searchParams.get("url"));
      if (!target) return json(request, { error: "unsupported_url" }, 400);

      try {
        const unavailable = await checkEmbed(target);
        return json(request, { unavailable }, 200, 3600);
      } catch {
        return json(request, { error: "check_failed" }, 502);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
