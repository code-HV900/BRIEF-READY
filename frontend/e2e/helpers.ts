import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

/** Paste the example request and analyse it (saved responses backend). */
export async function analyseExample(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /Try the example/ }).click();
  await page.getByRole("button", { name: /Analyse request/ }).click();
  await expect(page.getByRole("heading", { name: "Here’s what we found" })).toBeVisible();
}

/** Open the "Review all items & extras" area. */
export async function openDetails(page: Page) {
  const toggle = page.getByRole("button", { name: /Review all items/ });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
}

/** The card of one item in the "All items" list. */
export function itemCard(page: Page, text: string) {
  return page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: /^Select REQ-/ }) })
    .filter({ hasText: text })
    .first();
}
