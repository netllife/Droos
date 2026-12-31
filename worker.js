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
  /* دروس «مقاطع دعوية» المضافة 2026-12-31: فيسبوك حاجب فك روابط
     المشاركة من Cloudflare، فأصولها متحقق منها حيًا واحد واحد. */
  "1EVWHU4baN": "https://www.facebook.com/reel/1230469035979313/",
  "1d6XCVPaum": "https://www.facebook.com/reel/1746684013683994/",
  "1ED6Vzw2CJ": "https://www.facebook.com/reel/1172841012326943/",
  "1ACTEFtEp1": "https://www.facebook.com/reel/1829040578349222/",
  "1Jaj15ouqy": "https://www.facebook.com/reel/1466094921859934/",
  "1EiMUAnJfE": "https://www.facebook.com/reel/1185768607278341/",
  "1ALGyutiAL": "https://www.facebook.com/reel/1714740920438557/",
  "1FvCrtNqSf": "https://www.facebook.com/reel/1718098243311876/",
  "159hq1dbVxX": "https://www.facebook.com/reel/1057408040729219/",
  "1MtuiARn46": "https://www.facebook.com/reel/1719561699681009/",
  "1Ehcp5WC23": "https://www.facebook.com/reel/1866170137960667/",
  "1FgvjwPYcw": "https://www.facebook.com/reel/924984194007307/",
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
  /* لا نأخذ أول رقم فيديو يقابلنا في الصفحة أبدًا: صفحة الدخول أو المشغّل
     فيها فيديوهات مقترحة، وأول video_id/watch/reel فيها ممكن يكون فيديو
     تاني غير الدرس، فيتحول رابط الدرس لفيديو غلط. اللي يتصدق بس هو
     الرابط اللي الصفحة معلنة إنه رابطها هي: canonical أو og:url. */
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

function canonicalHrefFromHtml(html) {
  const text = String(html || "").slice(0, 1500000);
  const metaPatterns = [
    /<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i,
    /<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:url["']/i,
  ];
  for (const pattern of metaPatterns) {
    const match = text.match(pattern);
    if (match) return match[1].replace(/&amp;/g, "&").replace(/\\\//g, "/");
  }
  return "";
}

function isFacebookPostUrl(raw) {
  try {
    const url = new URL(raw);
    if (!/(^|\.)facebook\.com$/i.test(url.hostname)) return false;
    return /\/posts\/(?:[^/]+\/)?\d{5,}\/?$/i.test(url.pathname) ||
      /\/story\.php$/i.test(url.pathname);
  } catch {
    return false;
  }
}

/* تتبّع تحويلات فيسبوك يدويًا: لا نقبل إلا وصولًا نهائيًا لرابط
   reel/watch/videos نفسه، أو canonical/og:url المعلن في الصفحة.
   روابط posts/story اللي بنعدي عليها بنحتفظ بيها كوسيط موثوق لأنه
   جاي من تحويل فيسبوك نفسه لرابط المشاركة، مش من جسم صفحة فيها
   فيديوهات مقترحة. */
async function fetchFacebookChain(start, userAgent) {
  const intermediates = [];
  let current = start;
  for (let hop = 0; hop < 8; hop++) {
    const canonical = canonicalFromUrl(current);
    if (canonical) return { canonical, intermediates };
    if (isFacebookPostUrl(current) && !intermediates.includes(current)) {
      intermediates.push(current);
    }
    let response;
    try {
      response = await fetch(current, {
        method: "GET",
        redirect: "manual",
        headers: {
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.7",
          "User-Agent": userAgent,
        },
        cf: { cacheTtl: 0, cacheEverything: false },
      });
    } catch {
      break;
    }
    const location = response.headers.get("Location");
    if (location && response.status >= 300 && response.status < 400) {
      const next = new URL(location, current);
      if (!/(^|\.)facebook\.com$/i.test(next.hostname) &&
          !/(^|\.)fb\.watch$/i.test(next.hostname)) break;
      current = next.href;
      continue;
    }
    const contentType = response.headers.get("Content-Type") || "";
    if (response.status === 200 && contentType.includes("text/html")) {
      const href = canonicalHrefFromHtml(await response.text());
      if (href) {
        const fromHtml = canonicalFromUrl(href);
        if (fromHtml) return { canonical: fromHtml, intermediates };
        if (isFacebookPostUrl(href) && !intermediates.includes(href)) {
          intermediates.push(href);
        }
      }
    }
    break;
  }
  return { canonical: "", intermediates };
}

/* صفحة تضمين المنشور الرسمية لمنشور بعينه: لو فيها video_id واحد
   بس مكرر، ده فيديو المنشور نفسه. لو أكتر من رقم مختلف نرفض،
   عشان ما ناخدش فيديو مقترح غلط. */
async function resolveViaPostPlugin(postUrl) {
  const plugin = "https://www.facebook.com/plugins/post.php?href=" +
    encodeURIComponent(postUrl) + "&show_text=false";
  /* صفحة تضمين المنشور بترد 400 بهوية موبايل عادية، لكنها بترد
     بهوية زاحف فيسبوك نفسه وبتحمل video_id المنشور. بنجرب الزاحف
     الأول ثم جوجل ثم الموبايل احتياطيًا. */
  const userAgents = [
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Googlebot/2.1 (+http://www.google.com/bot.html)",
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36",
  ];
  for (const userAgent of userAgents) {
    try {
      const response = await fetch(plugin, {
        method: "GET",
        redirect: "follow",
        headers: {
          "Accept": "text/html,application/xhtml+xml",
          "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.7",
          "User-Agent": userAgent,
        },
        cf: { cacheTtl: 0, cacheEverything: false },
      });
      const contentType = response.headers.get("Content-Type") || "";
      if (!contentType.includes("text/html")) continue;
      const html = (await response.text()).slice(0, 1500000);
      const ids = [...new Set(
        [...html.matchAll(/"video_id"\s*:\s*"?(\d{5,})"?/g)].map((m) => m[1])
      )];
      if (ids.length === 1) return `https://www.facebook.com/watch/?v=${ids[0]}`;
    } catch {}
  }
  return "";
}

async function resolveFacebookShare(startUrl) {
  const userAgents = [
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Googlebot/2.1 (+http://www.google.com/bot.html)",
  ];
  const starts = startUrl.hostname.toLowerCase().includes("fb.watch")
    ? [startUrl.href]
    : [
        startUrl.href,
        "https://mbasic.facebook.com" + startUrl.pathname + startUrl.search,
        "https://touch.facebook.com" + startUrl.pathname + startUrl.search,
      ];
  const intermediates = [];
  /* حتى لو فيسبوك رفض هوية الزاحف من مصدر الطلب، تحويل رابط
     المشاركة العادي بيعدي على story.php برقم المنشور، ومنه صفحة
     تضمين المنشور الرسمية بتدينا رقم الفيديو نفسه. */
  const plain = await fetchFacebookChain(
    startUrl.href,
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36"
  );
  if (plain.canonical) return plain.canonical;
  for (const item of plain.intermediates) {
    if (!intermediates.includes(item)) intermediates.push(item);
  }
  for (const intermediate of intermediates) {
    const viaPlugin = await resolveViaPostPlugin(intermediate);
    if (viaPlugin) return viaPlugin;
  }
  for (const start of starts) {
    for (const userAgent of userAgents) {
      const result = await fetchFacebookChain(start, userAgent);
      if (result.canonical) return result.canonical;
      for (const item of result.intermediates) {
        if (!intermediates.includes(item)) intermediates.push(item);
      }
    }
  }
  for (const intermediate of intermediates) {
    const variants = [intermediate];
    try {
      const url = new URL(intermediate);
      if (/\/story\.php$/i.test(url.pathname)) {
        variants.push("https://mbasic.facebook.com" + url.pathname + url.search);
      }
    } catch {}
    for (const variant of variants) {
      for (const userAgent of userAgents) {
        const result = await fetchFacebookChain(variant, userAgent);
        if (result.canonical) return result.canonical;
      }
    }
    const viaPlugin = await resolveViaPostPlugin(intermediate);
    if (viaPlugin) return viaPlugin;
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

  /* الحل الدائم لروابط مشاركة فيسبوك الجديدة: mbasic/touch بهوية
     زاحف فيسبوك أو جوجل بيحوّلوا رابط share/r وshare/v العام لمنشور
     الفيديو ثم لأصله reel/watch. بنجرّب أكتر من طريق لأن رد فيسبوك
     بيختلف حسب مصدر الطلب، والمقفول/المحذوف بيروح لصفحة دخول فلا
     نصدقه ويبقى غير متفك. */
  const shareHost = startUrl.hostname.replace(/^www\./, "").toLowerCase();
  if (shareHost === "facebook.com" || shareHost === "m.facebook.com" ||
      shareHost === "web.facebook.com" || shareHost === "fb.watch") {
    const resolvedShare = await resolveFacebookShare(startUrl);
    if (resolvedShare) return resolvedShare;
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

/* العبرة بالأصل: أبعاد الفيديو الحقيقية من بيانات صفحة مشغّل فيسبوك
   نفسها (videoData: original_width/original_height/aspect_ratio)،
   مربوطة برقم الفيديو نفسه حتى لا نأخذ أبعاد فيديو مقترح. */
function facebookVideoInfoFromHtml(html, expectedId) {
  const text = String(html || "").slice(0, 2000000);
  const dimsIn = (seg) => {
    const oh = seg.match(/"original_height"\s*:\s*(\d+)/);
    const ow = seg.match(/"original_width"\s*:\s*(\d+)/);
    if (!oh || !ow) return null;
    const height = parseInt(oh[1], 10);
    const width = parseInt(ow[1], 10);
    if (!(width > 0) || !(height > 0)) return null;
    const ratio = width / height;
    const aspect = seg.match(/"aspect_ratio"\s*:\s*([0-9.]+)/);
    const declared = aspect ? parseFloat(aspect[1]) : 0;
    if (declared > 0 && Math.abs(declared - ratio) > 0.05 && Math.abs(declared - height / width) > 0.05) return null;
    return { ratio, width, height, portrait: ratio < 1 };
  };
  if (expectedId) {
    /* رقم الفيديو نفسه بيتكرر في الصفحة، والأبعاد ممكن تكون بعد
       التكرارات، فبنفتش حوالين كل ظهور للرقم من غير ما نقطع عند
       تكراره، وبنقف بس عند رقم فيديو مختلف. */
    const re = new RegExp('"video_id"\\s*:\\s*"?' + expectedId + '"?', "g");
    let m;
    while ((m = re.exec(text))) {
      let seg = text.slice(m.index, m.index + 120000);
      const others = [...seg.matchAll(/"video_id"\s*:\s*"?(\d{5,})"?/g)]
        .filter((x) => x[1] !== String(expectedId));
      if (others.length) seg = seg.slice(0, others[0].index);
      const info = dimsIn(seg);
      if (info) return info;
    }
    return null;
  }
  return dimsIn(text);
}

async function facebookVideoInfo(target) {
  const resolved = await resolveUrl(target);
  const href = resolved || target.href;
  const idMatch = href.match(/\/(?:reels?|videos)\/(\d{5,})/i) ||
    href.match(/[?&]v=(\d{5,})/i) ||
    target.href.match(/\/(?:reels?|videos)\/(?:[^/]+\/)?(\d{5,})/i);
  const id = idMatch ? idMatch[1] : "";
  const hrefs = [...new Set([
    href,
    id ? "https://www.facebook.com/reel/" + id + "/" : "",
    id ? "https://www.facebook.com/watch/?v=" + id : "",
  ].filter(Boolean))];
  const agents = [
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36",
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36",
  ];
  for (const h of hrefs) {
    for (const ua of agents) {
      try {
        const plugin = "https://www.facebook.com/plugins/video.php?href=" +
          encodeURIComponent(h) + "&show_text=false";
        const response = await fetch(plugin, {
          method: "GET",
          redirect: "follow",
          headers: {
            "Accept": "text/html,application/xhtml+xml",
            "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.7",
            "User-Agent": ua,
          },
          cf: { cacheTtl: 0, cacheEverything: false },
        });
        const contentType = response.headers.get("Content-Type") || "";
        if (!contentType.includes("text/html")) continue;
        const info = facebookVideoInfoFromHtml(await response.text(), id);
        if (info) return { ...info, url: resolved || "" };
      } catch {}
    }
  }
  return null;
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
             والموقع يفتحه جوه المشغّل، ولو ما اشتغلش يظهر شريط فيه
             رابط «شاهده على فيسبوك». */
          const host = target.hostname.replace(/^www\./, "").toLowerCase();
          const isFacebook = host === "facebook.com" || host === "m.facebook.com" ||
            host === "web.facebook.com" || host === "fb.watch";
          return json(request, { error: "not_resolved", fbOpen: isFacebook, mode: isFacebook ? "embed" : "" }, 422);
        }
        return json(request, { url: resolved, fbOpen: false, mode: "embed" });
      } catch {
        return json(request, { error: "resolve_failed" }, 502);
      }
    }

    if (url.pathname === "/api/video-info") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: corsHeaders(request) });
      }
      if (request.method !== "GET") return json(request, { error: "method_not_allowed" }, 405);

      const target = parseAllowedUrl(url.searchParams.get("url"));
      const host = target ? target.hostname.replace(/^www\./, "").toLowerCase() : "";
      const isFacebook = host === "facebook.com" || host === "m.facebook.com" ||
        host === "web.facebook.com" || host === "fb.watch";
      if (!target || !isFacebook) return json(request, { error: "unsupported_url" }, 400);

      try {
        const info = await facebookVideoInfo(target);
        if (!info) return json(request, { error: "info_not_found" }, 422);
        return json(request, info, 200, 86400);
      } catch {
        return json(request, { error: "info_failed" }, 502);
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
