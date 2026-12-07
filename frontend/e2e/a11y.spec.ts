import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { analyseExample, itemCard, openDetails } from "./helpers";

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
  await expect(page.getByRole("button", { name: /Analyse request/ })).toBeVisible();
  await scan(page, "input");

  await analyseExample(page);
  await scan(page, "questions");

  await openDetails(page);
  const item = itemCard(page, "place orders online");
  await item.getByRole("button", { name: /More actions for/ }).click();
  await page.getByRole("button", { name: /^Possible meanings/ }).click();
  await page.getByRole("button", { name: "Show possible meanings" }).click();
  await expect(page.getByRole("region", { name: /Possible meanings of/ })).toBeVisible();
  await item.getByRole("button", { name: /More actions for/ }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await scan(page, "all items (meanings + edit open)");

  await page.getByRole("tab", { name: /What-if scenarios/ }).click();
  await page.getByRole("button", { name: "Suggest scenarios" }).click();
  await expect(page.getByRole("article").first()).toBeVisible();
  await scan(page, "scenarios");

  await page.getByRole("tab", { name: /Build rules/ }).click();
  await scan(page, "build rules");
  await page.getByRole("tab", { name: /History/ }).click();
  await scan(page, "history");

  await page.getByRole("button", { name: /^Submit/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Project brief (draft)" })).toBeVisible();
  await page.waitForTimeout(300); // let colour transitions finish before measuring contrast
  await scan(page, "brief (preview)");
  await dialog.getByRole("tab", { name: "Edit Markdown" }).click();
  await scan(page, "brief (edit)");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /^❓ Help$/ }).click();
  await page.waitForTimeout(300);
  await scan(page, "help");
});
