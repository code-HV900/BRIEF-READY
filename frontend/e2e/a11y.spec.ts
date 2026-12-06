import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

// Automated WCAG 2.1 AA scan (axe-core) of every screen. Automated checks catch only part of
// the problems; keyboard and screen-reader behaviour is also reviewed by hand (docs/decisions.md).
async function scan(page: Page, screen: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${screen}: [${v.impact ?? "?"}] ${v.id}: ${v.help}\n` +
      v.nodes
        .slice(0, 3)
        .map((n) => `    ${n.target.join(" ")} ${n.failureSummary ?? ""} ${n.html.slice(0, 160)}`)
        .join("\n"),
  );
  expect(found, found.join("\n")).toEqual([]);
}

test("every screen passes an automated WCAG 2.1 AA scan", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Analyse request" })).toBeVisible();
  await scan(page, "input");

  await page.getByRole("button", { name: "Use the example request" }).click();
  await page.getByRole("button", { name: "Analyse request" }).click();
  await expect(page.getByRole("heading", { name: "Review" })).toBeVisible();
  await scan(page, "questions");

  await page.getByRole("tab", { name: /Requirements/ }).click();
  const row = page.getByRole("row").filter({ hasText: "place orders online" }).first();
  await row.getByRole("button", { name: "Meanings" }).click();
  await page.getByRole("button", { name: "Show possible meanings" }).click();
  await expect(page.getByRole("region", { name: /Possible meanings of/ })).toBeVisible();
  await row.getByRole("button", { name: "Edit" }).click();
  await scan(page, "requirements (meanings + edit open)");

  await page.getByRole("tab", { name: /Scenarios/ }).click();
  await page.getByRole("button", { name: "Suggest scenarios" }).click();
  await expect(page.getByRole("article").first()).toBeVisible();
  await scan(page, "scenarios");

  await page.getByRole("tab", { name: /Semantic Lock/ }).click();
  await scan(page, "Semantic Lock");
  await page.getByRole("tab", { name: "Brief" }).click();
  await expect(page.getByLabel("Brief (Markdown, editable)")).toHaveValue(/Project brief/);
  await expect(page.getByRole("button", { name: "Copy Markdown" })).toBeEnabled();
  await page.waitForTimeout(300); // let colour transitions finish before measuring contrast
  await scan(page, "Brief");
  await page.getByRole("tab", { name: /History/ }).click();
  await scan(page, "History");
});
