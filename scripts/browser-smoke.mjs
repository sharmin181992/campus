import { spawn } from "node:child_process";
import process from "node:process";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const server = spawn("npm", ["run", "preview", "--", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], {
  stdio: "inherit",
  env: { ...process.env, CI: "1" },
});
let browser;
try {
  let ready = false;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch("http://127.0.0.1:4173/");
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error("Vite preview did not become ready on port 4173.");

  await mkdir("artifacts", { recursive: true });
  browser = await chromium.launch({ headless: true });
  for (const viewport of [{ name: "mobile", width: 390, height: 844 }, { name: "tablet", width: 768, height: 1024 }, { name: "desktop", width: 1365, height: 900 }]) {
    const page = await browser.newPage({ viewport: { width: viewport.width, height: viewport.height } });
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.route("https://campus-smoke.supabase.co/rest/v1/public_campus_activity**", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    });
    await page.route("https://campus-smoke.supabase.co/auth/v1/otp**", async (route) => {
      await route.fulfill({
        status: 200,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "apikey, authorization, content-type, x-client-info",
          "access-control-allow-methods": "POST, OPTIONS",
        },
        contentType: "application/json",
        body: "{}",
      });
    });
    const response = await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle", timeout: 30000 });
    if (!response?.ok()) throw new Error(`${viewport.name}: landing page returned HTTP ${response?.status() ?? "no response"}`);
    if (!(await page.locator("main.public-home").count())) throw new Error(`${viewport.name}: public landing root is missing.`);
    if (!(await page.locator("h1").count())) throw new Error(`${viewport.name}: primary heading is missing.`);
    for (const section of ["campus-connect", "activities", "features", "how-it-works"]) {
      if (!(await page.locator(`#${section}`).count())) throw new Error(`${viewport.name}: #${section} section is missing.`);
    }
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
    }));
    if (dimensions.document > dimensions.viewport + 1) {
      throw new Error(`${viewport.name}: horizontal overflow (${dimensions.document}px > ${dimensions.viewport}px).`);
    }
    const unnamedControls = await page.locator("a, button, input, select, textarea").evaluateAll((nodes) => nodes
      .filter((node) => {
        const element = node;
        const name = element.getAttribute("aria-label") || element.getAttribute("title") || element.innerText || element.value || "";
        return !name.trim();
      })
      .map((node) => node.outerHTML.slice(0, 160)));
    if (unnamedControls.length) throw new Error(`${viewport.name}: controls without an accessible name: ${unnamedControls.join(" | ")}`);

    await page.screenshot({ path: `artifacts/landing-${viewport.name}.png`, fullPage: true });
    await page.keyboard.press("Tab");
    const firstFocus = await page.evaluate(() => {
      const element = document.activeElement;
      if (!element || element === document.body) return { tag: "body", outline: "none", width: "0px" };
      const style = getComputedStyle(element);
      return { tag: element.tagName.toLowerCase(), outline: style.outlineStyle, width: style.outlineWidth };
    });
    if (firstFocus.tag === "body" || firstFocus.outline === "none" || Number.parseFloat(firstFocus.width) < 2) {
      throw new Error(`${viewport.name}: first keyboard-focused control has no visible focus indicator (${JSON.stringify(firstFocus)}).`);
    }
    await page.locator("header").getByRole("button", { name: "Create account", exact: true }).click();
    if (!(await page.getByRole("heading", { name: "Join your campus community." }).count())) {
      throw new Error(`${viewport.name}: homepage create-account action did not open signup.`);
    }
    await page.screenshot({ path: `artifacts/signup-${viewport.name}.png`, fullPage: true });
    await page.locator("#campus-email").fill("signup@example.com");
    const signupResponse = page.waitForResponse((item) => item.url().includes("/auth/v1/otp"));
    await page.getByRole("button", { name: "Create account with email" }).click();
    const signupRequest = (await signupResponse).request().postDataJSON();
    if (signupRequest.create_user !== true) throw new Error(`${viewport.name}: signup request did not enable account creation.`);
    if (!(await page.locator(".live-email-next-step").count())) throw new Error(`${viewport.name}: signup did not show native Supabase email-link instructions.`);
    await page.screenshot({ path: `artifacts/signup-sent-${viewport.name}.png`, fullPage: true });
    if (await page.locator("#campus-email-code").count()) throw new Error(`${viewport.name}: UI incorrectly requests an OTP code not supplied by the default email template.`);

    await page.getByRole("button", { name: "Back to homepage" }).click();
    await page.locator("header").getByRole("button", { name: "Log in", exact: true }).click();
    if (!(await page.getByRole("heading", { name: "Welcome back to your campus." }).count())) {
      throw new Error(`${viewport.name}: homepage login action did not open login.`);
    }
    await page.locator("#campus-email").fill("existing@example.com");
    const loginResponse = page.waitForResponse((item) => item.url().includes("/auth/v1/otp"));
    await page.getByRole("button", { name: "Email me a sign-in link" }).click();
    const loginRequest = (await loginResponse).request().postDataJSON();
    if (loginRequest.create_user !== false) throw new Error(`${viewport.name}: login request unexpectedly enabled account creation.`);
    if (!(await page.locator(".live-email-next-step").count())) throw new Error(`${viewport.name}: login did not show native Supabase email-link instructions.`);

    const expiredLinkResponse = await page.goto("http://127.0.0.1:4173/?error=access_denied&error_code=otp_expired", { waitUntil: "networkidle", timeout: 30000 });
    if (!expiredLinkResponse?.ok() || !(await page.locator(".public-auth-notice").count())) {
      throw new Error(`${viewport.name}: expired email-link recovery notice was not shown.`);
    }
    if (pageErrors.length) throw new Error(`${viewport.name}: uncaught browser errors: ${pageErrors.join("; ")}`);
    console.log(`PASS ${viewport.name}: landing design, email-link signup/login, key sections, no overflow, named controls, keyboard focus, no uncaught errors.`);
    await page.close();
  }
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
