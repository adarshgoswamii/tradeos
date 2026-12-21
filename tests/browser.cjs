const assert = require("node:assert/strict");
const { test } = require("node:test");
const { chromium } = require("playwright");

test("creates a supplier, submits a request, approves it, and issues one order", async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const url = process.env.TRADEOS_URL || "http://127.0.0.1:3005/";
    assert.equal((await page.goto(url)).status(), 200);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").textContent(), "Skip to workspace");
    await page.getByLabel("Sample role").selectOption("buyer");
    await page.getByLabel("Supplier name").fill("QA Supply");
    await page.getByRole("button", { name: "Add supplier" }).click();
    await page.getByText("Supplier added.", { exact: true }).waitFor();
    await page.getByLabel("Sample role").selectOption("requester");
    await page.getByLabel("Request title").fill("QA spare parts");
    await page.getByRole("combobox", { name: "Supplier", exact: true }).selectOption({ label: "QA Supply" });
    await page.getByLabel("Amount (INR)").fill("250.25");
    await page.getByRole("button", { name: "Submit request" }).click();
    await page.getByText("Request submitted.", { exact: true }).waitFor();
    await page.getByLabel("Search requests").fill("QA Supply");
    const request = page.locator(".request");
    assert.equal(await request.count(), 1);
    assert.equal(await request.getByRole("button", { name: "Approve request" }).count(), 0);
    await page.getByText("Request approved.", { exact: true }).waitFor();
    await page.getByLabel("Sample role").selectOption("approver");
    await request.getByRole("button", { name: "Approve request" }).click();
    assert.equal(await request.locator(".state").textContent(), "Approved");
    assert.equal(await page.locator(":focus").getAttribute("id"), "status");
    await page.getByLabel("Sample role").selectOption("buyer");
    await request.getByRole("button", { name: "Issue purchase order" }).click();
    await page.getByText("Purchase order issued.", { exact: true }).waitFor();
    assert.equal(await request.locator(".state").textContent(), "Ordered · PO-3");
    assert.equal(await request.getByRole("button", { name: "Issue purchase order" }).count(), 0);
    await page.reload();
    await page.getByRole("combobox", { name: "Status", exact: true }).selectOption("Ordered");
    assert.equal(await request.count(), 1);
    assert.equal(await request.locator(".state").textContent(), "Ordered · PO-3");
    await page.getByText("Issued PO-3 for PR-3.").waitFor();
    await page.getByLabel("Search requests").fill("missing");
    await page.getByText("No requests match these filters.").waitFor();

    for (const width of [1280, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
  } finally {
    await browser.close();
  }
});

test("a stale tab cannot overwrite an approval", async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const context = await browser.newContext();
    const first = await context.newPage();
    const second = await context.newPage();
    for (const page of [first, second]) {
      await page.goto(process.env.TRADEOS_URL || "http://127.0.0.1:3005/");
      await page.getByLabel("Sample role").selectOption("approver");
    }
    await first.getByRole("button", { name: "Approve request" }).click();
    await first.getByText("Request approved.", { exact: true }).waitFor();
    await second.locator("details summary").click();
    await second.getByLabel("Rejection reason").fill("Duplicate");
    await second.getByRole("button", { name: "Reject request" }).click();
    await second.getByText(/Activity changed in another tab/).waitFor();
    assert.equal(await second.getByLabel("Rejection reason").inputValue(), "Duplicate");
    await second.reload();
    await second.getByText("Approved PR-1.", { exact: true }).waitFor();
    assert.equal(await second.getByText("Rejected PR-1.", { exact: true }).count(), 0);
  } finally {
    await browser.close();
  }
});
