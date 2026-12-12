import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Paste the example request and analyse it (saved responses backend). */
export async function analyseExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the example/ }).click();
  await page.getByRole("button", { name: /Analyse request/ }).click();
  await expect(page.getByRole("heading", { name: "Here’s what we found" })).toBeVisible();
}

/** Select one requirement in the Requirements list; returns its row with the actions open. */
export async function openItem(page: Page, text: string) {
  const row = page
    .getByRole("button", { name: /^Select REQ-/ })
    .filter({ hasText: text })
    .first();
  if ((await row.getAttribute("aria-expanded")) !== "true") await row.click();
  return page.getByRole("listitem").filter({ has: row }).first();
}
