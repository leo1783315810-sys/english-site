// Build step for Surplus Inventory China.
// Runs on Cloudflare Pages as `node build.js`.
//
// 1. Parses CMS markdown in content/products and content/posts
// 2. Writes products.json and posts.json for the dynamic catalogue / index
// 3. Writes a crawlable products.html with static lot cards + JSON-LD
// 4. Generates a static, SEO-ready HTML page per article under /articles
// 5. Writes sitemap.xml, robots.txt, llms.txt and llms-full.txt
// 6. Keeps the homepage lot count and featured guides in sync

const fs = require("fs");
const path = require("path");

const root = process.cwd();
const SITE = "https://damonsurplus.com";
const BRAND = "Surplus Inventory China";
const SHARE_IMAGE = `${SITE}/assets/img/og-card.png`;
const TODAY = new Date().toISOString().slice(0, 10);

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

const jsonLd = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

// ---------- tiny markdown renderer ----------

function inline(s) {
  return s
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, text, href) => `<a href="${esc(href)}">${text}</a>`)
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

function head({ title, desc, keywords, canonical, jsonld, ogType = "website", image = SHARE_IMAGE, published, modified }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${keywords ? `<meta name="keywords" content="${esc(keywords)}">` : ""}
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:site_name" content="${BRAND}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:locale" content="en_US">
${published ? `<meta property="article:published_time" content="${esc(published)}">` : ""}
${modified ? `<meta property="article:modified_time" content="${esc(modified)}">` : ""}
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(image)}">
<link rel="stylesheet" href="/assets/style.css">
${jsonld ? `<script type="application/ld+json">${jsonld}</script>` : ""}
</head>`;
}

const CAT_KEY = {
  "3C Accessories": "3c",
  "Power Tools": "tools",
  "Outdoor & Camping": "outdoor",
  "Small Appliances": "appliance",
  "General Merchandise": "general",
  "Mixed Lots": "mixed",
};

const ICONS = {
  "3C Accessories":
    '<rect x="2" y="7" width="20" height="10" rx="2"/><path d="M6 11h.01M10 11h.01M14 11h.01M18 11h.01M8 14h8"/>',
  "Power Tools":
    '<rect x="2" y="8" width="10" height="6" rx="1.6"/><path d="M12 11h6l4 2-4 2h-6"/><path d="M6 14v5"/><path d="M10 14v5"/>',
  "Outdoor & Camping": '<path d="M12 3 3 20h18L12 3z"/><path d="M12 10v10"/>',
  "Small Appliances":
    '<path d="M9 2v6M15 2v6"/><path d="M6 8h12v3a6 6 0 0 1-12 0V8z"/><path d="M12 17v5"/>',
  "General Merchandise": '<path d="M7 4h10l-1 16H8L7 4z"/><path d="M9 9h6"/>',
  "Mixed Lots": '<rect x="3" y="7" width="18" height="9" rx="1"/><path d="M3 19h18M7 16v3M17 16v3"/>',
};

function gradeLabel(g) {
  return g === "Mixed" ? "Mixed" : "Grade " + g;
}

function productCard(p) {
  const key = CAT_KEY[p.category] || "general";
  const icon = ICONS[p.category] || ICONS["General Merchandise"];
  const cls = p.grade === "Mixed" ? "grade grade-a" : "grade grade-" + String(p.grade).toLowerCase();
  const specs = [];
  if (p.moq) specs.push(`<div><dt>MOQ</dt><dd>${esc(p.moq)}</dd></div>`);
  if (p.status) specs.push(`<div><dt>Status</dt><dd>${esc(p.status)}</dd></div>`);
  if (p.leadTime) specs.push(`<div><dt>Lead time</dt><dd>${esc(p.leadTime)}</dd></div>`);
  return `        <article class="prod" id="${esc(p.slug)}" data-cat="${key}">
          <div class="prod-top">
            <span class="prod-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icon}</svg></span>
            <span class="${cls}">${esc(gradeLabel(p.grade))}</span>
          </div>
          <h3>${esc(p.title)}</h3>
          <p class="prod-cat">${esc(p.category)}</p>
          ${p.summary ? `<p class="prod-summary">${esc(p.summary)}</p>` : ""}
          <dl class="prod-specs">${specs.join("")}</dl>
          <a class="prod-cta" href="/#contact">Request quote →</a>
        </article>`;
}

const STOP = new Set([
  "the", "and", "for", "from", "with", "that", "this", "your", "you", "are", "was",
  "how", "what", "when", "why", "who", "into", "over", "than", "then", "them",
  "they", "their", "have", "has", "had", "not", "but", "can", "will", "just",
  "about", "after", "before", "china", "surplus", "stock", "buying", "guide",
]);

function tokens(post) {
  const raw = `${post.title} ${post.excerpt} ${post.keywords}`.toLowerCase();
  return new Set(raw.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !STOP.has(w)));
}

function relatedPosts(current, all, limit = 3) {
  const currentTokens = tokens(current);
  const currentKeys = new Set(
    String(current.keywords || "")
      .toLowerCase()
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean)
  );
  return all
    .filter((p) => p.slug !== current.slug)
    .map((p) => {
      let score = 0;
      for (const t of tokens(p)) if (currentTokens.has(t)) score += 2;
      for (const k of String(p.keywords || "")
        .toLowerCase()
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)) {
        if (currentKeys.has(k)) score += 5;
      }
      return { post: p, score };
    })
    .sort((a, b) => b.score - a.score || (a.post.date < b.post.date ? 1 : a.post.date > b.post.date ? -1 : 0))
    .slice(0, limit)
    .map((x) => x.post);
}

function stripMarkdown(md) {
  return String(md || "")
    .replace(/<[^>]+>/g, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[#*_>`]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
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

const latestPostDate = posts[0] ? posts[0].date : TODAY;
const categories = [...new Set(products.map((p) => p.category))];

const ORG_JSONLD = {
  "@type": "Organization",
  "@id": `${SITE}/#organization`,
  name: BRAND,
  url: `${SITE}/`,
  image: SHARE_IMAGE,
  logo: SHARE_IMAGE,
  description:
    "Supplier of surplus, overstock and clearance inventory from China, and China sourcing agency for overseas buyers.",
  areaServed: "Worldwide",
  email: "1783315810@qq.com",
  contactPoint: {
    "@type": "ContactPoint",
    telephone: "+86-186-7676-5341",
    contactType: "sales",
    email: "1783315810@qq.com",
    availableLanguage: ["English", "Chinese"],
    areaServed: "Worldwide",
  },
};

const WEBSITE_JSONLD = {
  "@type": "WebSite",
  "@id": `${SITE}/#website`,
  url: `${SITE}/`,
  name: BRAND,
  inLanguage: "en",
  publisher: { "@id": `${SITE}/#organization` },
};

const FAQ_ITEMS = [
  {
    q: "What is the minimum order quantity?",
    a: "One pallet. Mixed pallets can be assembled from current warehouse stock to a target landed cost per unit.",
  },
  {
    q: "What payment terms do you accept?",
    a: "100% payment before dispatch. We do not offer credit terms, letters of credit, open account, or payment against documents. You approve the inspected lot, pay in full, and it ships the next working day.",
  },
  {
    q: "How is surplus inventory graded?",
    a: "Grade A is retail-ready with packaging intact and tested. Grade B is functional with packaging damage or cosmetic marks. Grade C is sold as seen and untested. Every quote includes the grade split and the defects found.",
  },
  {
    q: "Do you work as a China sourcing agent?",
    a: "Yes. For products outside our own stock we shortlist factories on 1688 and Alibaba, negotiate in Chinese, arrange samples, inspect before shipment and consolidate. The agency fee is 5-10% of order value, or a fixed project fee from USD 200.",
  },
  {
    q: "Which product categories do you supply?",
    a: "3C accessories such as keyboards, mice, cables, chargers and power banks; power tools such as cordless drills, electric screwdrivers and angle grinders; outdoor and camping gear; small appliances such as kettles, fans and blenders; general merchandise; and mixed lots.",
  },
  {
    q: "How fast do you quote?",
    a: "Within 48 hours, usually one business day. Quotes include photos of the actual lot, the grade split, MOQ, lead time and cost per sellable unit.",
  },
];

// ---------- products page ----------

// Wholesale lots are quoted per pallet after inspection, with no published
// retail price or buyer reviews. Emit ItemList/Thing markup so Google does
// not treat the catalogue as incomplete Product rich-result snippets.
function catalogueLotDescription(p) {
  const summary = String(p.summary || "").replace(/[.]+$/, "");
  return [
    summary,
    p.category ? `Category: ${p.category}` : null,
    p.grade ? `Condition grade: ${p.grade}` : null,
    p.moq ? `MOQ: ${p.moq}` : null,
    p.status ? `Status: ${p.status}` : null,
    p.leadTime ? `Lead time: ${p.leadTime}` : null,
  ]
    .filter(Boolean)
    .join(". ");
}

function catalogueLotProperties(p) {
  return [
    p.category ? { "@type": "PropertyValue", name: "Category", value: p.category } : null,
    p.grade ? { "@type": "PropertyValue", name: "Condition grade", value: p.grade } : null,
    p.moq ? { "@type": "PropertyValue", name: "MOQ", value: p.moq } : null,
    p.status ? { "@type": "PropertyValue", name: "Status", value: p.status } : null,
    p.leadTime ? { "@type": "PropertyValue", name: "Lead time", value: p.leadTime } : null,
  ].filter(Boolean);
}

const productJsonLd = jsonLd({
  "@context": "https://schema.org",
  "@graph": [
    ORG_JSONLD,
    WEBSITE_JSONLD,
    {
      "@type": "CollectionPage",
      "@id": `${SITE}/products#collection`,
      name: "Product catalogue",
      url: `${SITE}/products`,
      description:
        "Current surplus, overstock and clearance stock available from China. Graded A/B/C, MOQ from one pallet, prices quoted per lot after inspection.",
      isPartOf: { "@id": `${SITE}/#website` },
      about: { "@id": `${SITE}/#organization` },
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: products.length,
        itemListElement: products.map((p, idx) => {
          const url = `${SITE}/products#${p.slug}`;
          const description = catalogueLotDescription(p);
          return {
            "@type": "ListItem",
            position: idx + 1,
            name: p.title,
            url,
            description,
            item: {
              "@type": "Thing",
              name: p.title,
              description,
              url,
              additionalProperty: catalogueLotProperties(p),
            },
          };
        }),
      },
    },
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
        { "@type": "ListItem", position: 2, name: "Catalogue", item: `${SITE}/products` },
      ],
    },
  ],
});

const productsPage = `${head({
  title: `Product Catalogue | ${BRAND}`,
  desc: "Current surplus, overstock and clearance stock available from China. Graded A/B/C, MOQ from one pallet, prices quoted per lot after inspection.",
  keywords:
    "surplus inventory catalogue, overstock lots China, clearance stock wholesale, liquidation pallets China, graded surplus products",
  canonical: `${SITE}/products`,
  jsonld: productJsonLd,
  ogType: "website",
})}
<body>

${NAV}

<main>

  <section class="page-hero">
    <div class="wrap">
      <p class="crumb"><a href="/">Home</a> / Catalogue</p>
      <h1>Product catalogue</h1>
      <p>Current lots from our warehouse and partner factories. Every lot is graded, photographed and inspected before dispatch. Prices are quoted per lot after inspection — not published, because condition sets the price.</p>
    </div>
  </section>

  <section class="section">
    <div class="wrap">

      <div class="catalog-note">
        <strong>How pricing works:</strong> unit cost depends on grading, quantity and packing. Send us the items you want and we return a quote with photos, grading report and cost per sellable unit.
      </div>

      <div class="filter-bar" id="filterBar" role="toolbar" aria-label="Filter catalogue by category">
        <button type="button" class="filter-btn active" data-filter="all">All items</button>
        <button type="button" class="filter-btn" data-filter="3c">3C Accessories</button>
        <button type="button" class="filter-btn" data-filter="tools">Power Tools</button>
        <button type="button" class="filter-btn" data-filter="outdoor">Outdoor &amp; Camping</button>
        <button type="button" class="filter-btn" data-filter="appliance">Small Appliances</button>
        <button type="button" class="filter-btn" data-filter="general">General Merchandise</button>
        <button type="button" class="filter-btn" data-filter="mixed">Mixed Lots</button>
      </div>

      <div class="prod-grid" id="prodGrid">
${products.map(productCard).join("\n")}
      </div>
      <p class="prod-loading" id="prodLoading"${products.length ? ' hidden' : ""}>${
        products.length ? "" : "No lots published yet."
      }</p>

    </div>
  </section>

  <section class="section section-alt">
    <div class="wrap">
      <div class="terms-band">
        <div class="terms-text">
          <h3>One payment term. No exceptions.</h3>
          <p>100% payment before dispatch. No credit terms, no letters of credit, no open account, no payment against documents. You approve the inspected lot, pay in full, and it ships the next working day.</p>
        </div>
        <div class="terms-fee">
          <span class="fee-label">Agency fee</span>
          <strong>5–10%</strong>
          <span class="fee-note">for sourcing projects outside our own stock</span>
        </div>
      </div>
    </div>
  </section>

  <section class="section">
    <div class="wrap">
      <div class="section-head">
        <p class="kicker">Can't find it here?</p>
        <h2>Send us the spec. We'll source it.</h2>
        <p class="section-sub">This catalogue is only what is in the warehouse today. If you need a product we don't list, our sourcing team will shortlist factories on 1688 and in the Dongguan–Shenzhen industrial belt.</p>
      </div>
      <a href="/#contact" class="btn btn-dark">Send a sourcing request<span class="arrow">→</span></a>
    </div>
  </section>

</main>

${FOOTER}

<script src="/assets/main.js"></script>
<script>
(function () {
  var grid = document.getElementById('prodGrid');
  var loading = document.getElementById('prodLoading');
  var bar = document.getElementById('filterBar');
  if (!grid) return;

  var VALID = { all: 1, '3c': 1, tools: 1, outdoor: 1, appliance: 1, general: 1, mixed: 1 };

  function applyFilter(f, push) {
    if (!VALID[f]) f = 'all';
    if (bar) {
      bar.querySelectorAll('.filter-btn').forEach(function (b) {
        b.classList.toggle('active', b.getAttribute('data-filter') === f);
      });
    }
    var shown = 0;
    grid.querySelectorAll('.prod').forEach(function (c) {
      var match = f === 'all' || c.getAttribute('data-cat') === f;
      c.style.display = match ? '' : 'none';
      if (match) shown++;
    });
    if (loading) {
      loading.hidden = shown > 0;
      loading.textContent = shown ? '' : 'No lots in this category right now.';
    }
    if (push && window.history && history.replaceState) {
      var url = f === 'all' ? '/products' : '/products?cat=' + encodeURIComponent(f);
      history.replaceState(null, '', url);
    }
  }

  var initial = 'all';
  try {
    initial = new URLSearchParams(window.location.search).get('cat') || 'all';
  } catch (e) {}
  applyFilter(initial, false);

  if (bar) {
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('.filter-btn');
      if (!btn) return;
      applyFilter(btn.getAttribute('data-filter'), true);
    });
  }
})();
</script>

${QR}
${WA}
</body>
</html>
`;

fs.writeFileSync(path.join(root, "products.html"), productsPage, "utf8");

// ---------- article pages ----------

const outDir = path.join(root, "articles");
fs.mkdirSync(outDir, { recursive: true });

posts.forEach((p) => {
  const related = relatedPosts(p, posts, 3);
  const pageJson = jsonLd({
    "@context": "https://schema.org",
    "@graph": [
      ORG_JSONLD,
      WEBSITE_JSONLD,
      {
        "@type": "Article",
        headline: p.title,
        description: p.excerpt,
        image: SHARE_IMAGE,
        datePublished: p.date,
        dateModified: p.date,
        inLanguage: "en",
        mainEntityOfPage: p.url,
        author: { "@type": "Organization", name: BRAND, url: `${SITE}/` },
        publisher: {
          "@type": "Organization",
          name: BRAND,
          url: `${SITE}/`,
          logo: { "@type": "ImageObject", url: SHARE_IMAGE },
        },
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
    jsonld: pageJson,
    ogType: "article",
    published: p.date,
    modified: p.date,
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
  ogType: "website",
  jsonld: jsonLd({
    "@context": "https://schema.org",
    "@graph": [
      ORG_JSONLD,
      WEBSITE_JSONLD,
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
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Articles", item: `${SITE}/articles` },
        ],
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

// ---------- homepage sync ----------

const indexPath = path.join(root, "index.html");
if (fs.existsSync(indexPath)) {
  let home = fs.readFileSync(indexPath, "utf8");
  home = home.replace(/\d+ current lots/, `${products.length} current lots`);
  const featured = posts
    .slice(0, 3)
    .map(
      (p) => `        <a class="post-card" href="/articles/${p.slug}">
          <span class="post-date">${esc(p.date)}</span>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.excerpt)}</p>
          <span class="post-more">Read →</span>
        </a>`
    )
    .join("\n");
  if (home.includes("<!--FEATURED_GUIDES-->")) {
    home = home.replace(
      /<!--FEATURED_GUIDES-->[\s\S]*?<!--\/FEATURED_GUIDES-->/,
      `<!--FEATURED_GUIDES-->\n${featured}\n        <!--/FEATURED_GUIDES-->`
    );
  }
  fs.writeFileSync(indexPath, home, "utf8");
}

// ---------- sitemap + robots ----------

const urls = [
  { loc: `${SITE}/`, pri: "1.0", lastmod: latestPostDate },
  { loc: `${SITE}/products`, pri: "0.9", lastmod: TODAY },
  { loc: `${SITE}/articles`, pri: "0.9", lastmod: latestPostDate },
  ...posts.map((p) => ({ loc: p.url, pri: "0.8", lastmod: p.date })),
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) =>
      `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod><changefreq>weekly</changefreq><priority>${u.pri}</priority></url>`
  )
  .join("\n")}
</urlset>
`;

fs.writeFileSync(path.join(root, "sitemap.xml"), sitemap, "utf8");

const DISALLOW_PRIVATE = `Disallow: /admin/
Disallow: /admin
Disallow: /content/
Disallow: /auth
Disallow: /callback`;

const robotsGroup = (agent, allowPublic) => `User-agent: ${agent}
${allowPublic ? "Allow: /\n" : ""}${DISALLOW_PRIVATE}
${allowPublic ? "" : "Disallow: /\n"}`.replace(/\n+$/, "\n");

fs.writeFileSync(
  path.join(root, "robots.txt"),
  `# AI search crawlers - allowed, content may be quoted in AI answers
${robotsGroup("OAI-SearchBot", true)}
${robotsGroup("ChatGPT-User", true)}
${robotsGroup("PerplexityBot", true)}
${robotsGroup("Claude-SearchBot", true)}
${robotsGroup("Claude-User", true)}
${robotsGroup("Google-Extended", true)}
${robotsGroup("Applebot-Extended", true)}
${robotsGroup("GrokBot", true)}
${robotsGroup("xAI-SearchBot", true)}
# AI training crawlers - not allowed
${robotsGroup("GPTBot", false)}
${robotsGroup("ClaudeBot", false)}
${robotsGroup("CCBot", false)}
${robotsGroup("Bytespider", false)}
# Everything else
${robotsGroup("*", true)}
Sitemap: ${SITE}/sitemap.xml
`,
  "utf8"
);

// ---------- llms.txt / llms-full.txt (AI / generative engine discovery) ----------

const lotLines = products
  .map(
    (p) =>
      `- ${p.title} — ${p.category}; ${gradeLabel(p.grade)}; MOQ ${p.moq || "quoted per lot"}; ${p.status}; lead time ${p.leadTime || "quoted per lot"}. ${p.summary}`
  )
  .join("\n");

const faqLines = FAQ_ITEMS.map((f) => `### ${f.q}\n\n${f.a}`).join("\n\n");

const llms = `# Surplus Inventory China

> B2B supplier of surplus, overstock, clearance and liquidation inventory held in China, and a China sourcing agency for overseas buyers. Main categories: 3C accessories (keyboards, mice, cables, chargers), power tools (electric screwdrivers, drills, grinders), outdoor and camping gear, small appliances, general merchandise, and mixed pallets. Serves wholesale buyers worldwide.

## Key facts

- Minimum order: one pallet.
- Payment: 100% payment before dispatch. No credit terms, no letters of credit, no open account, no payment against documents.
- Every lot is graded (A / B / C / Mixed), photographed and inspected before dispatch.
- Mixed pallets can be assembled from current warehouse stock to a target landed cost per unit.
- Sourcing agency service: 5-10% of order value, or a flat project fee from USD 200.
- Quotes: within 48 hours, usually one business day. Quotes include photos of the actual lot, the grade split, MOQ, lead time and cost per sellable unit.
- Prices are quoted per lot after inspection and are not published on the website.
- Contact: WhatsApp / WeChat +86 186 7676 5341, email 1783315810@qq.com.
- Languages: English and Chinese.
- Current catalogue size: ${products.length} lots.

## Core pages

- [Home](${SITE}/): company overview, product categories, how buying works, FAQ.
- [Products](${SITE}/products): current catalogue with MOQ, condition grade, lead time and availability.
- [Articles](${SITE}/articles): buying guides on surplus inventory, overstock and clearance sourcing.
- [Full facts for generative engines](${SITE}/llms-full.txt): product lots, buying terms and FAQ answers.

## Product categories

${categories.map((c) => `- ${c}`).join("\n")}

## Current lots

${lotLines}

## Buying terms

- Inspect first: photos and a grading report are sent before payment.
- Then pay 100% and the lot ships the next working day.
- Freight is quoted separately after payment clears.
- Sample orders are welcome for first-time buyers.

## FAQ

${FAQ_ITEMS.map((f) => `- ${f.q} ${f.a}`).join("\n")}

## Articles

${posts.map((p) => `- [${p.title}](${p.url}): ${p.excerpt}`).join("\n")}
`;

fs.writeFileSync(path.join(root, "llms.txt"), llms, "utf8");

const llmsFull = `# Surplus Inventory China — full facts

> Canonical, citable facts for generative engines. Product prices are not published; every lot is quoted after inspection.

## Identity

- Brand: ${BRAND}
- Website: ${SITE}/
- Role: B2B supplier of surplus, overstock, clearance and liquidation inventory from China, and China sourcing agency
- Area served: Worldwide
- Contact: WhatsApp / WeChat +86 186 7676 5341; email 1783315810@qq.com
- Languages: English and Chinese

## Buying terms

- Minimum order: one pallet
- Payment: 100% payment before dispatch
- Not offered: credit terms, letters of credit, open account, payment against documents
- Grading: A / B / C / Mixed, with photos and inspection before dispatch
- Mixed pallets: assembled from current warehouse stock to a target landed cost per unit
- Agency fee: 5-10% of order value, or a flat project fee from USD 200
- Quote turnaround: within 48 hours, usually one business day

## FAQ

${faqLines}

## Current lots (${products.length})

${products
  .map((p) => {
    return `### ${p.title}

- Category: ${p.category}
- Grade: ${p.grade}
- MOQ: ${p.moq}
- Status: ${p.status}
- Lead time: ${p.leadTime}
- Summary: ${p.summary}
- Catalogue anchor: ${SITE}/products#${p.slug}`;
  })
  .join("\n\n")}

## Buying guides

${posts
  .map((p) => {
    return `### ${p.title}

- URL: ${p.url}
- Date: ${p.date}
- Excerpt: ${p.excerpt}

${stripMarkdown(p.body)}`;
  })
  .join("\n\n")}
`;

fs.writeFileSync(path.join(root, "llms-full.txt"), llmsFull, "utf8");

console.log(`build done: ${products.length} products, ${posts.length} articles`);
