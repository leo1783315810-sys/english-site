// IndexNow submitter for https://damonsurplus.com
// Zero dependencies: Node.js built-ins only (fs, path, global fetch).
//
// Usage:
//   node scripts/indexnow.js
//   node scripts/indexnow.js --all
//   node scripts/indexnow.js https://damonsurplus.com/articles/... [...]
//   node scripts/indexnow.js --dry-run
//   node scripts/indexnow.js --all --dry-run
//   node scripts/indexnow.js --dry-run https://damonsurplus.com/articles/...

const fs = require("fs");
const path = require("path");

const HOST = "damonsurplus.com";
const KEY = "460ca699b227b76cf97aa4406d021bb9";
const KEY_LOCATION = "https://damonsurplus.com/" + KEY + ".txt";
const ENDPOINT = "https://api.indexnow.org/indexnow";

const ROOT = path.resolve(__dirname, "..");
const KEY_FILE = path.join(ROOT, KEY + ".txt");
const SITEMAP_FILE = path.join(ROOT, "sitemap.xml");

function fail(message) {
  console.error(message);
  process.exit(1);
}

function verifyKeyFile() {
  if (!fs.existsSync(KEY_FILE)) {
    fail("IndexNow key file missing: " + KEY_FILE);
  }
  const content = fs.readFileSync(KEY_FILE, "utf8").trim();
  if (content !== KEY) {
    fail("IndexNow key file content does not match KEY");
  }
}

function parseSitemapUrls() {
  if (!fs.existsSync(SITEMAP_FILE)) {
    fail("sitemap.xml not found at repo root");
  }
  const xml = fs.readFileSync(SITEMAP_FILE, "utf8");
  const urls = [];
  const re = /<loc>([\s\S]*?)<\/loc>/g;
  let match;
  while ((match = re.exec(xml))) {
    const loc = match[1].trim();
    if (loc) urls.push(loc);
  }
  if (!urls.length) {
    fail("No <loc> URLs found in sitemap.xml");
  }
  return urls;
}

function parseArgs(argv) {
  const dryRun = argv.includes("--dry-run");
  const all = argv.includes("--all");
  const urls = argv.filter((arg) => arg !== "--dry-run" && arg !== "--all");
  const unknownFlags = urls.filter((arg) => arg.startsWith("-"));
  if (unknownFlags.length) {
    fail("Unknown flag(s): " + unknownFlags.join(", "));
  }
  return { dryRun, all, urls };
}

async function main() {
  verifyKeyFile();

  const { dryRun, all, urls: cliUrls } = parseArgs(process.argv.slice(2));
  const urlList = cliUrls.length && !all ? cliUrls : parseSitemapUrls();

  const payload = {
    host: HOST,
    key: KEY,
    keyLocation: KEY_LOCATION,
    urlList,
  };

  if (dryRun) {
    console.log(JSON.stringify(payload, null, 2));
    process.exit(0);
  }

  let response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    fail("IndexNow request failed: " + (err && err.message ? err.message : String(err)));
  }

  const body = await response.text();
  console.log(response.status);
  console.log(body);
  process.exit(response.status === 200 || response.status === 202 ? 0 : 1);
}

main();
