import { expect, test } from "@playwright/test";

// The MVP flow (CLAUDE.md Phase 6): paste -> review -> answer -> edit/approve -> copy brief.
test("paste, review, answer, approve, undo and copy the brief", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");

  await expect(page.getByRole("note").first()).toContainText("do not paste confidential");
  await page.getByRole("button", { name: "Use the example request" }).click();
  await page.getByRole("button", { name: "Analyse request" }).click();

  await expect(page.getByRole("heading", { name: "Review" })).toBeVisible();
  await expect(page.getByText("Saved responses:")).toBeVisible(); // rule 10 label
  await page.screenshot({ path: "test-results/screens/1-review.png", fullPage: true });

  // Answer the top question: pay in person. The gateway question must leave the queue.
  const queue = page.getByRole("list", { name: /Questions to ask next/ });
  const top = queue.getByRole("listitem").first();
  await expect(top).toContainText("How should customers pay");
  await top.getByLabel("In person").check();
  await top.getByRole("button", { name: "Save answer" }).click();
  await expect(page.getByRole("status").filter({ hasText: "answered" })).toBeVisible();
  await expect(queue).not.toContainText("How should customers pay");
  await expect(queue).not.toContainText("payment methods");
  await page.screenshot({ path: "test-results/screens/2-answered.png", fullPage: true });

  // Approve a confirmed requirement.
  await page.getByRole("tab", { name: /Requirements/ }).click();
  const menuRow = page.getByRole("row").filter({ hasText: "menu page" }).first();
  await menuRow.getByRole("button", { name: "Approve" }).click();
  await expect(menuRow).toContainText("Approved");

  // A fabricated quote is refused with the server's reason, and nothing changes.
  await menuRow.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Quote from the request").fill("free delivery for everyone");
  await page.getByRole("button", { name: "Save edit" }).click();
  await expect(page.getByText(/not in the original request/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.screenshot({ path: "test-results/screens/3-requirements.png", fullPage: true });

  // Undo the approval from History.
  await page.getByRole("tab", { name: /History/ }).click();
  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect(page.getByText(/Undid DEC-002/)).toBeVisible();

  // The brief reflects the client's answer and can be copied.
  await page.getByRole("tab", { name: "Brief" }).click();
  const brief = page.getByLabel("Brief (Markdown, editable)");
  await expect(brief).toHaveValue(/Client answer/);
  await expect(brief).toHaveValue(/To be confirmed/);
  await page.getByRole("button", { name: "Copy Markdown" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("# Project brief (draft)");
  await page.screenshot({ path: "test-results/screens/4-brief.png", fullPage: true });
});

test("keyboard: tabs move with arrow keys", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use the example request" }).click();
  await page.getByRole("button", { name: "Analyse request" }).click();
  await page.getByRole("tab", { name: /Questions/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /Requirements/ })).toBeFocused();
  await expect(page.getByRole("tab", { name: /Requirements/ })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});
