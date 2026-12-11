/**
 * Manual end-to-end smoke test for the deck-first Library flow.
 * No AI is needed; it verifies existing cards remain visible without offering manual deck assignment.
 */
import { chromium } from "playwright-core";
import pg from "pg";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:5173";
const SP = process.env.E2E_SCREENSHOT_DIR ?? fileURLToPath(new URL("./screenshots", import.meta.url));
mkdirSync(SP, { recursive: true });
const dbUrl = process.env.E2E_DATABASE_URL;
if (!dbUrl) { console.error("Set E2E_DATABASE_URL (name must end in _e2e)."); process.exit(2); }
if (!new URL(dbUrl).pathname.replace(/^\//, "").endsWith("_e2e")) { console.error("Refusing: database name must end in _e2e."); process.exit(2); }
const db = new pg.Client({ connectionString: dbUrl });
await db.connect();
await db.query("TRUNCATE decks, cards, sources, generation_jobs, study_sessions, user_preferences CASCADE");

const results = [];
const problems = [];
const check = (name, ok, detail = "") => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  -> " + detail : ""}`); };
const browser = await chromium.launch(process.env.E2E_CHROME_PATH ? { executablePath: process.env.E2E_CHROME_PATH, args: ["--no-sandbox"] } : { channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
page.on("console", (m) => m.type() === "error" && problems.push(`console: ${m.text()}`));
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("response", (r) => { if (r.url().includes("/api/") && r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`); });
const shot = (name) => page.screenshot({ path: `${SP}/${name}.png`, fullPage: true });
const api = async (method, path, body) => {
  const response = await page.request.fetch(`${BASE}/api${path}`, {
    method,
    data: body,
    headers: { "content-type": "application/json" },
  });
  if (!response.ok()) throw new Error(`${method} ${path} failed with ${response.status()}`);
  return response.json();
};

try {
  await api("POST", "/cards", { cardType: "term_definition", prompt: "What is an availability zone?", answer: "An isolated location within a region." });
  await api("POST", "/cards", { cardType: "short_answer", prompt: "What does VM stand for?", answer: "virtual machine" });
  const source = await api("POST", "/sources", {
    title: "Cloud notes",
    sourceType: "text",
    contentText: "An availability zone is an isolated location within a region. Zones have independent power, cooling and networking.",
  });

  await page.goto(`${BASE}/library`);
  await page.getByTestId("orphan-notice").waitFor();
  check("existing unassigned cards remain visible and are explained", /2 existing approved cards are not in a deck/.test(await page.getByTestId("orphan-notice").innerText()));
  const row = page.getByTestId("library-card").filter({ hasText: "What is an availability zone?" });
  await row.locator("summary").click();
  check("existing card content is preserved", (await row.getByText("An isolated location within a region.").count()) === 1);
  check("the Library no longer offers standalone card creation or deck assignment", (await page.getByRole("button", { name: "New card" }).count()) === 0 && (await page.getByLabel(/Add to deck/).count()) === 0);
  await shot("lib-1-existing-cards");

  await page.getByRole("button", { name: "New deck" }).click();
  await page.getByLabel("Deck title").fill("My first deck");
  await page.getByRole("button", { name: "Create deck" }).click();
  await page.waitForURL(/\/decks\//);
  await page.getByRole("heading", { name: "Generate more cards" }).waitFor();
  check("new deck is ready to generate cards from a source", await page.getByRole("button", { name: "Start studying" }).isDisabled());

  await page.getByLabel("Source").selectOption({ label: "Cloud notes" });
  await page.getByRole("button", { name: "Continue to generation" }).click();
  await page.waitForURL(new RegExp(`/generate\\?sourceId=${source.id}&deckId=`));
  check("choosing a source carries the target deck into shared generation", await page.getByLabel("Deck for these cards").inputValue() !== "new");
  await page.setViewportSize({ width: 375, height: 800 });
  check("source generation view has no horizontal scroll on a phone", await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await shot("lib-2-phone");
} catch (err) {
  check("script completed", false, String(err).split("\n")[0]);
  await shot("lib-error").catch(() => undefined);
} finally {
  check("no console errors, page errors or 5xx", problems.length === 0, problems.join(" | "));
  await browser.close();
  await db.end();
  const failed = results.filter((r) => !r.ok).length;
  console.log(`${results.length - failed}/${results.length} checks passed`);
  process.exit(failed === 0 ? 0 : 1);
}
