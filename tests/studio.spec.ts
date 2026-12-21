import { test, expect } from "@playwright/test";

// Run against a disposable local database with an admin and priced marble
// (Emperador Dark, Nero Marquina, Bianco Carrara, in one thickness).
const origin = "http://127.0.0.1:3141";
const email = process.env.STUDIO_TEST_EMAIL;
const password = process.env.STUDIO_TEST_PASSWORD;
test.use({ channel: process.env.STUDIO_TEST_CHANNEL || "chromium" });
test.skip(!email || !password, "Provide local fixture login");
test.setTimeout(90000);
for (const locale of ["ka", "en"]) {
  test(
    "Studio: " + locale + " / tile, surface, comparison and presentation",
    async ({ page }) => {
      const ka = locale === "ka";
      await page.setViewportSize(
        ka ? { width: 393, height: 852 } : { width: 1440, height: 960 },
      );
      await page.goto(origin + "/" + locale + "/login");
      await page.locator("#email").fill(email!);
      await page.locator("#password").fill(password!);
      await page.locator("form:has(#password) button[type=submit]").click();
      await page.waitForURL(/\/dashboard/, { timeout: 15000 });
      await page.goto(origin + "/" + locale + "/calculator");
      await expect(page.locator(".ds-canvas")).toHaveCount(0);
      await page
        .getByRole("link", {
          name: ka ? "ნახაზების ბიბლიოთეკა" : "Design library",
        })
        .click();
      await page
        .locator(".ds-card")
        .filter({ hasText: "Triple Chevron" })
        .first()
        .getByRole("button")
        .first()
        .click();
      await expect(
        page.getByRole("heading", { name: "Design Studio" }),
      ).toBeVisible();
      const groups = page.locator(".ds-parts button");
      await expect(groups).toHaveCount(3);
      await expect(groups.nth(2)).toContainText("Carrara");
      await expect(page.locator(".ds-live")).toContainText("18");
      await page
        .getByRole("button", { name: ka ? "წყობა" : "Surface", exact: true })
        .click();
      await expect
        .poll(() => page.locator(".ds-canvas use").count())
        .toBeGreaterThan(3);
      await groups.nth(2).click();
      await page
        .locator(".ds-stones button")
        .filter({ hasText: "Emperador" })
        .click();
      await expect(groups.nth(0)).toContainText("Emperador");
      await expect(groups.nth(1)).toContainText("Marquina");
      await expect(groups.nth(2)).toContainText("Emperador");
      await page
        .locator(".ds-head")
        .getByRole("button", { name: ka ? "შედარება" : "Compare", exact: true })
        .click();
      const options = page.locator(".ds-option");
      await expect(options).toHaveCount(2);
      await options.nth(1).locator(".ds-parts button").nth(2).click();
      await options
        .nth(1)
        .locator(".ds-stones button")
        .filter({ hasText: "Carrara" })
        .click();
      await expect(
        options.first().locator(".ds-parts button").nth(2),
      ).toContainText("Emperador");
      const presented = page.waitForResponse(
        (r) =>
          r.url().includes("/presentation/") &&
          r.request().isNavigationRequest(),
      );
      await page
        .getByRole("button", { name: ka ? "კლიენტის რეჟიმი" : "Client mode" })
        .click();
      await page.waitForURL(/\/presentation\//);
      await expect(page.locator(".ds-show section")).toHaveCount(2);
      await expect(page.locator(".ds-show")).not.toContainText(
        /margin|profit|თვითღირებულება|მოგება|მარჟა/i,
      );
      const content = await (await presented).text();
      // The root next-intl dictionary contains translated field names. Check
      // numeric values and price structures in the actual response separately.
      const payload = content.replaceAll(String.fromCharCode(92, 34), '"');
      const from = payload.indexOf('"base":0,"options":[');
      const to = payload.indexOf('],"ka":', from);
      expect(from).toBeGreaterThan(-1);
      expect(to).toBeGreaterThan(from);
      expect(payload.slice(from, to)).not.toMatch(
        /"(?:cost|margin|discount|machine|profit|rates|costPerM2|laborRate|yield|setup|stock)"\s*:/,
      );
      expect(
        payload.match(
          /"(?:garnetPrice|assemblyMinPerPiece|productionCost|laborRate|defaultYieldPercent|costPerM2|profit|yield)"\s*:\s*"?[-0-9.]/g,
        ),
      ).toBeNull();
      expect(
        payload.match(
          /"(?:rates|cutRates|calculationInput|calculationOutput)"\s*:\s*[{[]/g,
        ),
      ).toBeNull();
    },
  );
}
