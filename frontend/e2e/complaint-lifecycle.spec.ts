/**
 * Login → log a Poor site → admin assigns → staff resolves → admin closes.
 * Requires ALLOW_DEMO_RESET=1 on the API (the test resets the demo data first).
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const PASSWORD = "Demo@123";
const DOMAIN = process.env.E2E_DOMAIN ?? "bmsit.in";

async function loginAs(browser: Browser, user: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("College email").fill(`${user}@${DOMAIN}`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(/\/(home|tasks|dashboard)/);
  return page;
}

test.beforeAll(async ({ request }) => {
  const login = await request.post("/api/v1/auth/login", { data: { email_id: `admin@${DOMAIN}`, password: PASSWORD } });
  expect(login.ok()).toBeTruthy();
  const { csrf } = await login.json();
  const reset = await request.post("/api/v1/admin/reset-demo", { headers: { "X-CSRF-TOKEN": csrf.access } });
  expect(reset.ok(), await reset.text()).toBeTruthy();
});

test("complaint lifecycle from a student's Poor log to closure", async ({ browser }) => {
  // 1. Student logs DR-04 (healthy in the seed) as Poor.
  const student = await loginAs(browser, "student2");
  await student.goto("/log/DR-04");
  await expect(student.getByRole("heading", { name: "Library Side Drain" })).toBeVisible();
  for (const q of ["blocked", "larvae", "standing"]) {
    await student.getByRole("switch", { name: new RegExp(q, "i") }).click();
  }
  await expect(student.getByRole("meter")).toHaveAttribute("aria-valuenow", "2");
  await student.getByLabel("pH value", { exact: true }).fill("7.2");
  await student.getByRole("radio", { name: /^Clear/ }).click();
  await student.locator("#photo-input").setInputFiles(path.join(here, "fixtures/site.jpg"));
  await expect(student.getByText(/KB after compression/)).toBeVisible();
  await student.getByRole("button", { name: /Submit/ }).click();
  const raised = student.getByText(/Complaint #\d+ raised/);
  await expect(raised).toBeVisible();
  const id = Number((await raised.textContent())!.match(/#(\d+)/)![1]);

  // 2. Admin assigns it to Ravi Kumar.
  const admin = await loginAs(browser, "admin");
  await admin.goto(`/complaints?c=${id}`);
  const drawer = admin.getByRole("dialog");
  await drawer.getByRole("button", { name: "Assign staff" }).click();
  await admin.getByRole("radio", { name: /Ravi Kumar/ }).click();
  await admin.getByRole("button", { name: "Confirm" }).click();
  await expect(admin.getByText(`Complaint #${id} → Assigned`)).toBeVisible();

  // 3. Staff starts and resolves with an after-photo.
  const staff = await loginAs(browser, "staff1");
  const card = staff.locator("article", { hasText: `#${id}` });
  await card.getByRole("button", { name: "Start work" }).click();
  await expect(card.getByRole("button", { name: "Mark resolved" })).toBeVisible();
  await card.getByRole("button", { name: "Mark resolved" }).click();
  await staff.locator("#photo-input").setInputFiles(path.join(here, "fixtures/after.jpg"));
  await expect(staff.getByText(/KB after compression/)).toBeVisible();
  await staff.getByLabel("What did you do?").fill("Cleared the blockage and sprayed larvicide.");
  await staff.getByRole("button", { name: "Submit as resolved" }).click();
  await expect(staff.getByText(`Complaint #${id} → Resolved`)).toBeVisible();

  // 4. Admin verifies and closes.
  await admin.goto(`/complaints?c=${id}`);
  await admin.getByRole("dialog").getByRole("button", { name: "Verify & close" }).click();
  await admin.getByRole("button", { name: "Close complaint" }).click();
  await expect(admin.getByText(`Complaint #${id} → Closed`)).toBeVisible();
  await admin.goto(`/complaints?c=${id}`);
  await expect(admin.getByRole("dialog").getByText("Open").first()).toBeVisible();
  await expect(admin.getByRole("dialog").getByText("Closed").first()).toBeVisible();
});
