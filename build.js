// Build step: turn the CMS-managed markdown files in content/products
// into a single products.json the catalogue page can fetch.
// Runs on Cloudflare Pages as `node build.js`.

const fs = require("fs");
const path = require("path");

const root = process.cwd();
const srcDir = path.join(root, "content", "products");
const outFile = path.join(root, "products.json");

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

  return {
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
    body: body.trim(),
  };
}

if (!fs.existsSync(srcDir)) {
  console.error("No content/products directory found");
  process.exit(1);
}

const products = fs
  .readdirSync(srcDir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => parse(path.join(srcDir, f)))
  .sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

fs.writeFileSync(
  outFile,
  JSON.stringify({ generated: new Date().toISOString(), count: products.length, products }, null, 2),
  "utf8"
);

console.log(`products.json written: ${products.length} items`);
