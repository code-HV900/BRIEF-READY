import { expect, test } from "@playwright/test";

import { analyseExample, itemCard, openDetails } from "./helpers";

// The main flow: paste -> answer (grouped questions, suggestions) -> approve -> submit -> copy.
test("paste, answer, approve, undo, submit and copy the brief", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await expect(page.locator("#privacy")).toBeVisible();
  await analyseExample(page);
  await expect(page.getByText(/responses recorded earlier/)).toBeVisible(); // rule 10 label
  await page.screenshot({ path: "test-results/screens/1-workspace.png", fullPage: true });

  // Questions are grouped, Missing first, and the most important one is marked.
  const missing = page.getByRole("region", { name: /^Missing \(\d+\)/ });
  await expect(missing).toBeVisible();
  await expect(page.getByRole("region", { name: /^Unclear \(\d+\)/ })).toBeVisible();
  const top = missing.getByRole("listitem").first();
  await expect(top).toContainText("How should customers pay");
  await expect(top).toContainText("Most important");
  await expect(top).toContainText("Why this matters");
  await expect(top).toContainText("Suggested for beginners");

  // Answer it: pay in person. The payment-methods question is no longer needed.
  await top.getByRole("radio", { name: "In person" }).check();
  await top.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Answer saved" })).toBeVisible();
  const yours = page.getByRole("region", { name: /Your answers \(1\)/ });
  await expect(yours).toContainText("How should customers pay");
  await expect(page.getByText(/Which payment methods/)).toBeHidden();

  // "Use this" takes the suggestion in one click; until then nothing is answered.
  const suggestion = page.getByRole("button", { name: /^Use this suggestion:/ }).first();
  await suggestion.click();
  await expect(page.getByRole("region", { name: /Your answers \(2\)/ })).toBeVisible();
  await expect(page.getByText(/2 of \d+ questions answered/)).toBeVisible();
  await page.screenshot({ path: "test-results/screens/2-answered.png", fullPage: true });

  // Approve a confirmed item.
  await openDetails(page);
  const menu = itemCard(page, "menu page");
  await menu.getByRole("button", { name: "Approve" }).click();
  await expect(menu).toContainText("Approved");

  // A fabricated quote is refused with the server's reason, and nothing changes.
  await menu.getByRole("button", { name: /More actions for/ }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Quote from the request").fill("free delivery for everyone");
  await page.getByRole("button", { name: "Save edit" }).click();
  await expect(page.getByText(/not in the original request/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  // Undo the approval from History.
  await page.getByRole("tab", { name: /History/ }).click();
  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect(page.getByText(/Undid DEC-/)).toBeVisible();

  // Submit: the brief opens, shows the client's answer, keeps open points "To be confirmed"
  // with the suggestion labelled, and can be copied.
  await page.getByRole("button", { name: /^Submit/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Project brief (draft)" })).toBeVisible();
  await page.screenshot({ path: "test-results/screens/3-brief.png" });
  await dialog.getByRole("tab", { name: "Edit Markdown" }).click();
  const brief = dialog.getByLabel("Brief (Markdown, editable)");
  await expect(brief).toHaveValue(/Client answer/);
  await expect(brief).toHaveValue(/To be confirmed/);
  await expect(brief).toHaveValue(/Suggested for beginners: .+ \(AI suggestion, not agreed\)/);
  await dialog.getByRole("button", { name: "Copy Markdown" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("# Project brief (draft)");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /^Submit/ })).toBeFocused();
});

test("keyboard: tabs move with arrow keys", async ({ page }) => {
  await analyseExample(page);
  await openDetails(page);
  await page.getByRole("tab", { name: /All items/ }).focus();
  await page.keyboard.press("ArrowRight");
  const next = page.getByRole("tab", { name: /What-if scenarios/ });
  await expect(next).toBeFocused();
  await expect(next).toHaveAttribute("aria-selected", "true");
});

test("help opens from the header and explains every main button", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^❓ Help$/ }).click();
  const help = page.locator("details#help");
  await expect(help).toHaveAttribute("open", "");
  for (const name of ["Use this", "Not sure yet", "Submit & get my brief", "Download PDF"]) {
    await expect(help).toContainText(name);
  }
});

// Improvements: Parallel Reality and scenarios, on saved responses.
test("readings and scenarios become client decisions in the brief", async ({ page }) => {
  await analyseExample(page);
  await openDetails(page);

  // Parallel Reality on "place orders online": readings are AI suggestions until chosen.
  const item = itemCard(page, "place orders online");
  await item.getByRole("button", { name: /More actions for/ }).click();
  await page.getByRole("button", { name: /^Possible meanings/ }).click();
  await page.getByRole("button", { name: "Show possible meanings" }).click();
  const readings = page.getByRole("region", { name: /Possible meanings of/ });
  await expect(readings.getByText("AI suggestion")).toBeVisible();
  await page.screenshot({ path: "test-results/screens/4-readings.png", fullPage: true });
  await readings.getByRole("button", { name: "The client means this" }).first().click();
  await expect(readings.getByText("✓ Chosen")).toBeVisible();
  await expect(item).toContainText("Approved");

  // Scenario: two customers order the last cake. The choice is stored as a business rule.
  await page.getByRole("tab", { name: /What-if scenarios/ }).click();
  await page.getByRole("button", { name: "Suggest scenarios" }).click();
  const card = page.getByRole("article").filter({ hasText: "the last item" });
  await expect(card).toContainText("cake");
  await card.getByRole("radio").first().check();
  await card.getByRole("button", { name: "Record the client’s choice" }).click();
  await expect(card).toContainText("Client chose:");
  const rule = (await card.getByText(/^Business rule:/).textContent())?.replace(
    "Business rule: ",
    "",
  );
  await page.screenshot({ path: "test-results/screens/5-scenarios.png", fullPage: true });

  await page.getByRole("button", { name: /^Submit/ }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Edit Markdown" }).click();
  const brief = dialog.getByLabel("Brief (Markdown, editable)");
  await expect(brief).toHaveValue(/Business rules chosen by the client/);
  expect(rule).toBeTruthy();
  expect(await brief.inputValue()).toContain(rule ?? "missing rule");
  await expect(brief).toHaveValue(/Meanings confirmed for unclear wording/);
});
