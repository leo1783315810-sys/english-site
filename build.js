// Build step for Surplus Inventory China.
// Runs on Cloudflare Pages as `node build.js`.
//
// 1. Parses CMS markdown in content/products and content/posts
// 2. Writes products.json and posts.json for the dynamic catalogue / index
// 3. Generates a static, SEO-ready HTML page per article under /articles
// 4. Writes sitemap.xml and robots.txt

const fs = require("fs");
const path = require("path");

const root = process.cwd();
const SITE = "https://damonsurplus.com";
const BRAND = "Surplus Inventory China";

const readDir = (rel) => {
  const dir = path.join(root, rel);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((f) => path.join(dir, f));
};

function unquote(raw) {
  const v = String(raw).trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) {
    return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  }
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) {
    return v.slice(1, -1).replace(/''/g, "'");
  }
  return v;
}

function parse(file) {
  const raw = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  const slug = path.basename(file, ".md");
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  const data = { slug };
  let body = raw;
  if (match) {
    body = match[2] || "";
    for (const line of match[1].split(/\r?\n/)) {
      const m = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
      if (m) data[m[1]] = unquote(m[2]);
    }
  }
  return { data, body: body.trim(), slug };
}

const esc = (s) =>
  String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// ---------- tiny markdown renderer ----------

function inline(s) {
  return s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*(?!\s)(.+?)\*(?=[\s).,;:!?]|$)/g, "$1<em>$2</em>");
}

function renderMarkdown(md) {
  const lines = md.replace(/\r/g, "").split("\n");
  const out = [];
  let i = 0;
  let listType = null;
  let table = [];

  const closeList = () => {
    if (listType) {
      out.push(listType === "ul" ? "</ul>" : "</ol>");
      listType = null;
    }
  };

  const flushTable = () => {
    if (!table.length) return;
    const rows = table.filter((r) => !/^\|[\s\-:|]+\|$/.test(r.trim()));
    if (rows.length) {
      const cells = (r) =>
        r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      out.push("<div class=\"table-wrap\"><table>");
      rows.forEach((r, idx) => {
        const tag = idx === 0 ? "th" : "td";
        out.push("<tr>" + cells(r).map((c) => `<${tag}>${inline(c)}</${tag}>`).join("") + "</tr>");
      });
      out.push("</table></div>");
    }
    table = [];
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (/^\|.*\|$/.test(trimmed)) {
      closeList();
      table.push(trimmed);
      i++;
      continue;
    } else if (table.length) {
      flushTable();
    }

    if (!trimmed) {
      closeList();
      i++;
      continue;
    }

    const h = trimmed.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      closeList();
      const level = h[1].length;
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      i++;
      continue;
    }

    const ul = trimmed.match(/^[-*]\s+(.*)$/);
    if (ul) {
      if (listType !== "ul") {
        closeList();
        out.push("<ul>");
        listType = "ul";
      }
      out.push(`<li>${inline(ul[1])}</li>`);
      i++;
      continue;
    }

    const ol = trimmed.match(/^\d+\.\s+(.*)$/);
    if (ol) {
      if (listType !== "ol") {
        closeList();
        out.push("<ol>");
        listType = "ol";
      }
      out.push(`<li>${inline(ol[1])}</li>`);
      i++;
      continue;
    }

    if (trimmed.startsWith(">")) {
      closeList();
      out.push(`<blockquote><p>${inline(trimmed.replace(/^>\s?/, ""))}</p></blockquote>`);
      i++;
      continue;
    }

    closeList();
    const para = [trimmed];
    i++;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (!next || /^(#{1,4}\s|[-*]\s|\d+\.\s|>|\|)/.test(next)) break;
      para.push(next);
      i++;
    }
    out.push(`<p>${inline(para.join(" "))}</p>`);
  }

  closeList();
  flushTable();
  return out.join("\n");
}

// ---------- shared chrome ----------

const NAV = `
<header class="site-header" id="header">
  <div class="wrap header-inner">
    <a class="brand" href="/">
      <span class="brand-mark">S</span>
      <span class="brand-text">SURPLUS<span class="dot">·</span>CHINA</span>
    </a>
    <nav class="nav">
      <a href="/products">Catalogue</a>
      <a href="/articles">Articles</a>
      <a href="/#sourcing">Sourcing</a>
      <a href="/#why">Why Us</a>
      <a href="/#process">Process</a>
      <a href="/#contact" class="nav-cta">Get Stock List</a>
    </nav>
  </div>
</header>`;

const FOOTER = `
<footer class="site-footer">
  <div class="wrap footer-top">
    <div class="footer-brand">
      <span class="brand-mark">S</span>
      <div>
        <strong>${BRAND}</strong>
        <p>Surplus · Overstock · Clearance · End-of-line inventory</p>
      </div>
    </div>
    <div class="footer-col">
      <h4>Services</h4>
      <a href="/products">Product catalogue</a>
      <a href="/articles">Buying guides</a>
      <a href="/#sourcing">China sourcing agency</a>
      <a href="/#sourcing">Inspection &amp; consolidation</a>
    </div>
    <div class="footer-col">
      <h4>Contact</h4>
      <a href="https://wa.me/8618676765341">+86 186 7676 5341</a>
      <a href="mailto:1783315810@qq.com">1783315810@qq.com</a>
    </div>
  </div>
  <div class="wrap footer-bottom">
    <p>© 2026 ${BRAND}. All rights reserved.</p>
    <p>Factory-direct surplus sourcing · China</p>
  </div>
</footer>`;

const QR = `
<div class="qr-slot qr-left">
  <div class="qr-card">
    <img src="/assets/img/qr-wechat.png" alt="WeChat QR code — scan to add us">
    <span>WeChat</span>
  </div>
</div>
<div class="qr-slot qr-right">
  <div class="qr-card">
    <img src="/assets/img/qr-whatsapp.png" alt="WhatsApp QR code — scan to chat with us">
    <span>WhatsApp</span>
  </div>
</div>`;

const WA = `
<a class="wa-float" href="https://wa.me/8618676765341?text=Hello%2C%20I%20would%20like%20to%20ask%20about%20your%20surplus%20%2F%20overstock%20stock%20from%20China.%20Could%20you%20share%20the%20current%20stock%20list%20and%20photos%3F" target="_blank" rel="noopener" aria-label="Chat on WhatsApp">
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.67-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>
  <span class="wa-label">Chat on WhatsApp</span>
</a>`;

function head({ title, desc, keywords, canonical, jsonld }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${keywords ? `<meta name="keywords" content="${esc(keywords)}">` : ""}
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="/assets/style.css">
${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ""}
</head>`;
}

// ---------- products ----------

const products = readDir("content/products")
  .map((f) => parse(f))
  .map(({ data, body, slug }) => ({
    slug,
    title: data.title || slug,
    category: data.category || "General Merchandise",
    grade: data.grade || "A",
    moq: data.moq || "",
    status: data.status || "In stock",
    leadTime: data.lead_time || "",
    summary: data.summary || "",
    order: Number(data.order) || 999,
    image: data.image || "",
    body,
  }))
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

fs.writeFileSync(
  path.join(root, "products.json"),
  JSON.stringify({ generated: new Date().toISOString(), count: products.length, products }, null, 2),
  "utf8"
);

// ---------- posts ----------

const posts = readDir("content/posts")
  .map((f) => parse(f))
  .map(({ data, body, slug }) => {
    const date = data.date || "2026-12-21";
    const urlSlug = data.slug || slug;
    return {
      slug: urlSlug,
      file: slug,
      title: data.title || urlSlug,
      date: String(date).slice(0, 10),
      excerpt: data.excerpt || "",
      keywords: data.keywords || "",
      body,
      html: renderMarkdown(body),
      url: `${SITE}/articles/${urlSlug}`,
    };
  })
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

fs.writeFileSync(
  path.join(root, "posts.json"),
  JSON.stringify(
    {
      generated: new Date().toISOString(),
      count: posts.length,
      posts: posts.map((p) => ({
        slug: p.slug,
        title: p.title,
        date: p.date,
        excerpt: p.excerpt,
        keywords: p.keywords,
        url: `/articles/${p.slug}`,
      })),
    },
    null,
    2
  ),
  "utf8"
);

// ---------- article pages ----------

const outDir = path.join(root, "articles");
fs.mkdirSync(outDir, { recursive: true });

const ORG_JSONLD = {
  "@type": "Organization",
  name: BRAND,
  url: SITE,
  description:
    "Supplier of surplus, overstock and clearance inventory from China, and China sourcing agency for overseas buyers.",
  contactPoint: {
    "@type": "ContactPoint",
    telephone: "+86-186-7676-5341",
    contactType: "sales",
    email: "1783315810@qq.com",
    availableLanguage: ["English", "Chinese"],
  },
};

posts.forEach((p, idx) => {
  const related = posts.filter((x) => x.slug !== p.slug).slice(0, 3);
  const jsonld = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      ORG_JSONLD,
      {
        "@type": "Article",
        headline: p.title,
        description: p.excerpt,
        datePublished: p.date,
        dateModified: p.date,
        inLanguage: "en",
        mainEntityOfPage: p.url,
        author: { "@type": "Organization", name: BRAND },
        publisher: { "@type": "Organization", name: BRAND, url: SITE },
        keywords: p.keywords,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Articles", item: `${SITE}/articles` },
          { "@type": "ListItem", position: 3, name: p.title, item: p.url },
        ],
      },
    ],
  });

  const page = `${head({
    title: `${p.title} | ${BRAND}`,
    desc: p.excerpt,
    keywords: p.keywords,
    canonical: p.url,
    jsonld,
  })}
<body>

${NAV}

<main>

  <section class="page-hero article-hero">
    <div class="wrap">
      <p class="crumb"><a href="/">Home</a> / <a href="/articles">Articles</a></p>
      <h1>${esc(p.title)}</h1>
      <p>${esc(p.excerpt)}</p>
      <p class="article-meta">Published ${esc(p.date)} · Buying guide</p>
    </div>
  </section>

  <section class="section">
    <div class="wrap article-wrap">
      <article class="article-body">
${p.html}
      </article>

      <aside class="article-aside">
        <div class="aside-card">
          <h3>Looking for stock now?</h3>
          <p>Browse current lots with grading, MOQ and lead times, or send us your sourcing list and get a quote with photos.</p>
          <a class="btn btn-dark" href="/products">View catalogue<span class="arrow">→</span></a>
          <a class="btn btn-ghost" href="/#contact">Request a quote</a>
        </div>
      </aside>
    </div>
  </section>

  <section class="section section-alt">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Keep reading</p>
        <h2>More buying guides</h2>
      </div>
      <div class="post-grid">
${related
  .map(
    (r) => `        <a class="post-card" href="/articles/${r.slug}">
          <span class="post-date">${esc(r.date)}</span>
          <h3>${esc(r.title)}</h3>
          <p>${esc(r.excerpt)}</p>
          <span class="post-more">Read →</span>
        </a>`
  )
  .join("\n")}
      </div>
    </div>
  </section>

</main>

${FOOTER}

<script src="/assets/main.js"></script>
${QR}
${WA}
</body>
</html>
`;

  fs.writeFileSync(path.join(outDir, `${p.slug}.html`), page, "utf8");
});

// ---------- articles index ----------

const indexPage = `${head({
  title: `Buying Guides: Sourcing Surplus Inventory from China | ${BRAND}`,
  desc:
    "Practical buying guides for importers sourcing surplus, overstock and clearance stock from China: grading, MOQ, freight, inspection and payment terms.",
  keywords:
    "surplus inventory guides, buying from China guide, overstock sourcing tips, China wholesale advice, import China checklist",
  canonical: `${SITE}/articles`,
  jsonld: JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      ORG_JSONLD,
      {
        "@type": "CollectionPage",
        name: "Buying guides",
        url: `${SITE}/articles`,
        description:
          "Buying guides for importers sourcing surplus, overstock and clearance inventory from China.",
        hasPart: posts.map((p) => ({
          "@type": "Article",
          headline: p.title,
          url: p.url,
          datePublished: p.date,
        })),
      },
    ],
  }),
})}
<body>

${NAV}

<main>

  <section class="page-hero">
    <div class="wrap">
      <p class="crumb"><a href="/">Home</a> / Articles</p>
      <h1>Buying guides</h1>
      <p>How surplus inventory is graded, priced, inspected and shipped from China. Written for importers who buy by the pallet and by the container — no theory, just the numbers and the paperwork.</p>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="post-grid">
${posts
  .map(
    (p) => `        <a class="post-card" href="/articles/${p.slug}">
          <span class="post-date">${esc(p.date)}</span>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.excerpt)}</p>
          <span class="post-more">Read →</span>
        </a>`
  )
  .join("\n")}
      </div>
    </div>
  </section>

  <section class="section section-alt">
    <div class="wrap">
      <div class="terms-band">
        <div class="terms-text">
          <h3>Ready to look at real stock?</h3>
          <p>Every lot in the catalogue is graded, photographed and inspected before dispatch. Send us your target category and cost and we will quote with photos and a grading report.</p>
        </div>
        <div class="terms-fee">
          <a class="btn btn-dark" href="/products">View catalogue<span class="arrow">→</span></a>
        </div>
      </div>
    </div>
  </section>

</main>

${FOOTER}

<script src="/assets/main.js"></script>
${QR}
${WA}
</body>
</html>
`;

fs.writeFileSync(path.join(root, "articles.html"), indexPage, "utf8");

// ---------- sitemap + robots ----------

const urls = [
  { loc: `${SITE}/`, pri: "1.0" },
  { loc: `${SITE}/products`, pri: "0.9" },
  { loc: `${SITE}/articles`, pri: "0.9" },
  ...posts.map((p) => ({ loc: p.url, pri: "0.8" })),
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url><loc>${u.loc}</loc><lastmod>${new Date().toISOString().slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>${u.pri}</priority></url>`
  )
  .join("\n")}
</urlset>
`;

fs.writeFileSync(path.join(root, "sitemap.xml"), sitemap, "utf8");

fs.writeFileSync(
  path.join(root, "robots.txt"),
  `# AI search crawlers - allowed, content may be quoted in AI answers
User-agent: OAI-SearchBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: Claude-SearchBot
Allow: /

User-agent: Claude-User
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Applebot-Extended
Allow: /

User-agent: GrokBot
Allow: /

User-agent: xAI-SearchBot
Allow: /

# AI training crawlers - not allowed
User-agent: GPTBot
Disallow: /

User-agent: ClaudeBot
Disallow: /

User-agent: CCBot
Disallow: /

User-agent: Bytespider
Disallow: /

# Everything else
User-agent: *
Allow: /

Sitemap: ${SITE}/sitemap.xml
`,
  "utf8"
);

// ---------- llms.txt (AI / generative engine discovery) ----------

const categories = [...new Set(products.map((p) => p.category))];

const llms = `# Surplus Inventory China

> B2B supplier of surplus, overstock, clearance and liquidation inventory held in China, and a China sourcing agency for overseas buyers. Main categories: 3C accessories (keyboards, mice, cables, chargers), power tools (electric screwdrivers, drills, grinders), outdoor and camping gear, small appliances, general merchandise, and mixed pallets.

## Key facts

- Minimum order: one pallet.
- Payment: 100% payment before dispatch. No credit terms, no letters of credit, no open account, no payment against documents.
- Every lot is graded (A / B / C / Mixed), photographed and inspected before dispatch.
- Mixed pallets can be assembled from current warehouse stock to a target landed cost per unit.
- Sourcing agency service: 5-10% of order value, or a flat project fee from USD 200.
- Contact: WhatsApp / WeChat +86 186 7676 5341, email 1783315810@qq.com.
- Languages: English and Chinese.

## Core pages

- [Home](${SITE}/): company overview, product categories, how buying works, FAQ.
- [Products](${SITE}/products): current catalogue with MOQ, condition grade, lead time and availability.
- [Articles](${SITE}/articles): buying guides on surplus inventory, overstock and clearance sourcing.

## Product categories

${categories.map((c) => `- ${c}`).join("\n")}

## Articles

${posts
  .map((p) => `- [${p.title}](${p.url}): ${p.excerpt}`)
  .join("\n")}
`;

fs.writeFileSync(path.join(root, "llms.txt"), llms, "utf8");

console.log(`build done: ${products.length} products, ${posts.length} articles`);
