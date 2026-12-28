# Surplus Inventory China — English Website

A static, fully English B2B website for surplus / overstock / clearance inventory.
No build step, no server, no database. Total hosting cost: **$0**.

---

## 1. What's inside

```
english-site/
├── index.html                 # Homepage (all sections, anchors)
├── assets/
│   ├── style.css              # All styling
│   └── main.js                # Scroll reveal + nav highlight
├── admin/
│   ├── index.html             # CMS entry point (open /admin to log in)
│   └── config.yml             # CMS collections: Products, Posts, Settings
├── content/
│   ├── products/              # Product entries (markdown)
│   ├── posts/                 # Blog entries (markdown)
│   └── settings/general.json  # Company name, WhatsApp, email
└── README.md
```

---

## 2. Deploy — Option A: Netlify via GitHub (recommended)

Decap CMS saves content back into a Git repository, so the site **must** be connected to GitHub. Drag-and-drop deployment publishes the site fine, but `/admin` will not be able to save anything.

### 2.1 Put the files on GitHub
1. Create a free account at **github.com**.
2. Install **GitHub Desktop** (desktop.github.com) and sign in — no commands needed.
3. In GitHub Desktop: **File → New repository** → name it `english-site` → Create.
4. Copy the contents of the `english-site` folder into the folder GitHub Desktop just created.
5. In GitHub Desktop: summary "first version" → **Commit to main** → **Publish repository** (private is fine).

### 2.2 Deploy on Netlify
1. Create a free account at **netlify.com** (sign up with GitHub).
2. **Add new site → Import an existing project → GitHub** → authorise → pick `english-site`.
3. Build command: leave empty. Publish directory: `/`. → **Deploy**.
4. The site is live at `xxx.netlify.app` within a minute.

### 2.3 Turn on the admin panel
1. Site configuration → **Identity** → **Enable Identity**.
2. Identity → **Services** → **Enable Git Gateway**.
3. Identity → **Invite users** → your own email.
4. Accept the invite email and set a password.
5. Open `https://your-site.netlify.app/admin/` → log in → publish products and posts.

> Netlify free tier: 100 GB bandwidth / month, unlimited sites. More than enough.

---

## 3. Deploy — Option B: Cloudflare Pages (fastest global CDN, no CMS)

Use this if you only want the site live fast and will edit files locally for now.

1. Create a free account at **dash.cloudflare.com**.
2. Go to **Workers & Pages → Create → Pages → Upload assets**.
3. Drag the `english-site` folder in. Deploy.
4. Site is live at `xxx.pages.dev`.
5. The `/admin` panel will **not** log in without extra OAuth setup — skip it on this route and edit the HTML/markdown directly.

---

## 4. Connect your own domain (both options)

1. Buy a domain (~$10/year) at Cloudflare Registrar, Namecheap or Alibaba Cloud.
2. **Do not** point it at a mainland-China host. Your buyers are overseas and Google ranks on speed.
3. In Netlify/Cloudflare Pages → **Custom domain** → add your domain.
4. Copy the DNS records they show you into your registrar's DNS panel.
5. Wait 10–60 minutes for propagation. HTTPS is issued automatically and free.

---

## 5. Editing content

| What you want to change | Where |
|---|---|
| Homepage text, sections, categories | `index.html` |
| Colors, spacing, fonts | `assets/style.css` → `:root` block at the top |
| WhatsApp / email / response time | `content/settings/general.json` and the contact block in `index.html` |
| WeChat / WhatsApp QR codes | Replace `assets/img/qr-wechat.png` and `assets/img/qr-whatsapp.png` — square PNG, 600×600 recommended, white background |
| Products | `/admin` → Products, or `content/products/*.md` |
| Blog posts | `/admin` → Blog Posts, or `content/posts/*.md` |
| Page title / meta description / OG tags | `<head>` of `index.html` (share image: `assets/img/og-card.png`) |

**After going live, replace `https://your-domain.com/` in the `<head>` of `index.html` with your real domain** — it appears in `canonical`, `og:url` and the JSON-LD block.

---

## 6. SEO checklist after launch (do these in order)

1. Replace every `your-domain.com` placeholder with the real domain.
2. Submit `https://your-domain.com/` to **Google Search Console** and request indexing.
3. Submit to **Bing Webmaster Tools** (also feeds ChatGPT search).
4. Create a `sitemap.xml` (any free generator) and upload it to the site root.
5. Add `robots.txt` allowing all crawlers:
   ```
   User-agent: *
   Allow: /
   Sitemap: https://your-domain.com/sitemap.xml
   ```
6. Keep AI **search** crawlers allowed (GPTBot, PerplexityBot, ClaudeBot) — they send traffic. Block only training-only crawlers if you care.
7. Keep the public site photo-free: category cards, the catalogue and social cards use SVG icons and the generated `assets/img/og-card.png`. Only the WeChat and WhatsApp QR codes stay as raster images.
8. After the site is live, notify Bing and other IndexNow engines: `node scripts/indexnow.js` (all `sitemap.xml` URLs) or `node scripts/indexnow.js https://damonsurplus.com/articles/...`. Preview with `--dry-run`. The key file `460ca699b227b76cf97aa4406d021bb9.txt` must stay at the site root so it is served at `https://damonsurplus.com/460ca699b227b76cf97aa4406d021bb9.txt`.

---

## IndexNow

IndexNow lets Bing and other participating search engines learn about new or updated pages immediately. Ownership is proved by the key file at the site root (`460ca699b227b76cf97aa4406d021bb9.txt`). After publishing pages or articles, run `node scripts/indexnow.js` to submit every URL in `sitemap.xml`, or pass specific URLs. Use `--dry-run` to print the JSON payload without sending a request. Do not call the live IndexNow API until `https://damonsurplus.com/460ca699b227b76cf97aa4406d021bb9.txt` is publicly reachable.

---

## 7. Next steps this template can grow into

- Split the one-pager into `/products`, `/about`, `/contact` pages
- A product listing page driven by `content/products/*.md`
- A blog index that lists `content/posts/*.md`
- A quote-request form wired to Formspree (free tier) or Netlify Forms
- Chinese version under `/zh/` with a language switcher

Tell me which one you want and it can be added without touching the design.
