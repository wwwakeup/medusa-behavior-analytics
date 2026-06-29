import { chromium, Page, Locator } from "playwright";

const BASE_URL = process.env.STOREFRONT_URL || "http://localhost:8000";
const COUNTRY_CODE = process.env.COUNTRY_CODE || "dk";
const RUNS = Number(process.env.RUNS || 5);
const TEST_BATCH = process.env.TEST_BATCH || "project_mvp_100_v1";
const TRAFFIC_TYPE = process.env.TRAFFIC_TYPE || "simulated";

const scenarioWeights = [
  { scenario: "browse_only", weight: 40 },
  { scenario: "product_compare", weight: 25 },
  { scenario: "cart_abandonment", weight: 20 },
  { scenario: "checkout_abandonment", weight: 10 },
  { scenario: "purchase_complete", weight: 5 },
] as const;

type Scenario = (typeof scenarioWeights)[number]["scenario"];

function pickScenario(): Scenario {
  const total = scenarioWeights.reduce((sum, item) => sum + item.weight, 0);
  let random = Math.random() * total;

  for (const item of scenarioWeights) {
    random -= item.weight;

    if (random <= 0) {
      return item.scenario;
    }
  }

  return "browse_only";
}

const wait = (page: Page, ms = 1000) => page.waitForTimeout(ms);

function url(path: string) {
  return `${BASE_URL}${path}`;
}

function taggedPath(path: string, scenario: Scenario) {
  const separator = path.includes("?") ? "&" : "?";
  const params = new URLSearchParams({
    traffic_type: TRAFFIC_TYPE,
    test_batch: TEST_BATCH,
    scenario,
  });

  return `${path}${separator}${params.toString()}`;
}

async function safeClick(locator: Locator, timeout = 5000) {
  const visible = await locator.isVisible({ timeout }).catch(() => false);
  const enabled = await locator.isEnabled({ timeout }).catch(() => false);

  if (visible && enabled) {
    await locator.click();
    return true;
  }

  return false;
}

async function clickFirstVisible(
  page: Page,
  selectors: string[],
  timeout = 4000,
) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    const clicked = await safeClick(locator, timeout);

    if (clicked) {
      await wait(page, 800);
      return true;
    }
  }

  return false;
}

async function clickText(page: Page, text: string | RegExp, timeout = 4000) {
  const locator = page.getByText(text).first();
  const clicked = await safeClick(locator, timeout);

  if (clicked) {
    await wait(page, 800);
    return true;
  }

  return false;
}

async function fillByName(page: Page, name: string, value: string) {
  const locator = page.locator(`[name="${name}"]`).first();
  const visible = await locator.isVisible({ timeout: 3000 }).catch(() => false);

  if (visible) {
    await locator.fill(value);
    await wait(page, 200);
    return true;
  }

  return false;
}

async function gotoStore(page: Page, scenario: Scenario) {
  const candidates = [
    `/${COUNTRY_CODE}/store`,
    `/${COUNTRY_CODE}`,
    "/store",
    "/",
  ];

  for (const path of candidates) {
    await page.goto(url(taggedPath(path, scenario)));
    await page.waitForLoadState("networkidle").catch(() => {});
    await wait(page, 1500);

    const productLinks = page.locator('a[href*="/products/"]');
    const count = await productLinks.count().catch(() => 0);

    if (count > 0) {
      console.log(`Found products at ${path}`);
      return;
    }
  }

  await page.screenshot({ path: "store-no-products.png", fullPage: true });
  throw new Error("Could not find product links on store pages");
}

async function openProduct(page: Page, scenario: Scenario) {
  await gotoStore(page, scenario);

  const productLinks = page.locator('a[href*="/products/"]');
  const count = await productLinks.count();

  for (let i = 0; i < count; i++) {
    const link = productLinks.nth(i);
    const visible = await link.isVisible().catch(() => false);

    if (visible) {
      await link.click();
      await page.waitForLoadState("networkidle").catch(() => {});
      await wait(page, 1500);
      console.log(`Opened product index ${i}`);
      return;
    }
  }

  await page.screenshot({
    path: "product-link-not-visible.png",
    fullPage: true,
  });
  throw new Error("Product links exist, but none are visible");
}

async function selectProductOption(page: Page) {
  const addButton = page.getByTestId("add-product-button");

  const alreadyEnabled = await addButton.isEnabled().catch(() => false);
  if (alreadyEnabled) {
    return;
  }

  const optionButtons = page.getByTestId("option-button");
  const count = await optionButtons.count().catch(() => 0);

  console.log(`Found ${count} option buttons`);

  for (let i = 0; i < count; i++) {
    const button = optionButtons.nth(i);
    const visible = await button.isVisible().catch(() => false);
    const enabled = await button.isEnabled().catch(() => false);

    if (visible && enabled) {
      await button.click();
      await wait(page, 500);

      const addEnabled = await addButton.isEnabled().catch(() => false);
      if (addEnabled) {
        console.log("Selected valid product option");
        return;
      }
    }
  }

  const fallbackSizeButtons = page
    .getByRole("button")
    .filter({ hasText: /xs|s|m|l|xl|one size/i });

  const fallbackCount = await fallbackSizeButtons.count().catch(() => 0);

  for (let i = 0; i < fallbackCount; i++) {
    const button = fallbackSizeButtons.nth(i);
    const visible = await button.isVisible().catch(() => false);
    const enabled = await button.isEnabled().catch(() => false);

    if (visible && enabled) {
      await button.click();
      await wait(page, 500);

      const addEnabled = await addButton.isEnabled().catch(() => false);
      if (addEnabled) {
        console.log("Selected valid fallback size option");
        return;
      }
    }
  }
}

async function addToCart(page: Page) {
  await selectProductOption(page);

  const addButton = page.getByTestId("add-product-button");
  await addButton.waitFor({ state: "visible", timeout: 15000 });

  const enabled = await addButton.isEnabled().catch(() => false);

  if (!enabled) {
    await page.screenshot({ path: "add-to-cart-disabled.png", fullPage: true });
    throw new Error("Add to cart button is disabled");
  }

  console.log("Clicking Add to cart");
  await addButton.click();

  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 3000);
}

async function beginCheckout(page: Page, scenario: Scenario) {
  console.log("Going to cart");
  await page.goto(url(taggedPath(`/${COUNTRY_CODE}/cart`, scenario)));
  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 1500);

  const checkoutButton = page.getByTestId("checkout-button");
  const visible = await checkoutButton
    .isVisible({ timeout: 15000 })
    .catch(() => false);

  if (!visible) {
    await page.screenshot({
      path: "cart-no-checkout-button.png",
      fullPage: true,
    });
    throw new Error("Checkout button is not visible. Cart may be empty.");
  }

  console.log("Clicking checkout button");
  await checkoutButton.click();

  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 2500);
}

async function fillAddress(page: Page) {
  console.log("Filling address");

  await fillByName(page, "email", `test${Date.now()}@example.com`);

  await fillByName(page, "shipping_address.first_name", "Test");
  await fillByName(page, "shipping_address.last_name", "User");
  await fillByName(page, "shipping_address.address_1", "Testvej 1");
  await fillByName(page, "shipping_address.company", "Test Company");
  await fillByName(page, "shipping_address.postal_code", "2100");
  await fillByName(page, "shipping_address.city", "Copenhagen");
  await fillByName(page, "shipping_address.province", "Copenhagen");
  await fillByName(page, "shipping_address.phone", "12345678");

  const countrySelect = page
    .locator('[name="shipping_address.country_code"]')
    .first();
  const countryVisible = await countrySelect
    .isVisible({ timeout: 2000 })
    .catch(() => false);

  if (countryVisible) {
    await countrySelect.selectOption(COUNTRY_CODE).catch(() => {});
  }

  const submitted =
    (await clickFirstVisible(page, [
      '[data-testid="submit-address-button"]',
      'button:has-text("Continue to delivery")',
      'button:has-text("Continue")',
    ])) || (await clickText(page, /continue to delivery/i));

  if (!submitted) {
    await page.screenshot({
      path: "address-submit-not-found.png",
      fullPage: true,
    });
    throw new Error("Could not submit address step");
  }

  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 2500);
}

async function chooseDelivery(page: Page) {
  console.log("Choosing delivery");

  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 3000);

  const deliveryCandidates = [
    '[data-testid="delivery-option-radio"]',
    '[data-testid*="delivery-option"] input[type="radio"]',
    'input[name="shipping_method"]',
    'input[name="delivery_option"]',
    'input[type="radio"]',
  ];

  let selected = false;

  for (const selector of deliveryCandidates) {
    const option = page.locator(selector).first();
    const visible = await option
      .isVisible({ timeout: 3000 })
      .catch(() => false);
    const count = await page
      .locator(selector)
      .count()
      .catch(() => 0);

    if (count > 0) {
      console.log(`Found delivery selector: ${selector}`);

      await option.click({ force: true }).catch(async () => {
        await option.check({ force: true }).catch(() => {});
      });

      selected = true;
      await wait(page, 1500);
      break;
    }

    if (visible) {
      await option.click({ force: true });
      selected = true;
      await wait(page, 1500);
      break;
    }
  }

  if (!selected) {
    const label = page.locator('label:has(input[type="radio"])').first();
    const labelVisible = await label
      .isVisible({ timeout: 3000 })
      .catch(() => false);

    if (labelVisible) {
      console.log("Selecting delivery option by label");
      await label.click({ force: true });
      selected = true;
      await wait(page, 1500);
    }
  }

  if (!selected) {
    await page.screenshot({
      path: "delivery-option-not-found.png",
      fullPage: true,
    });
    throw new Error("Could not find delivery option");
  }

  const submitCandidates = [
    '[data-testid="submit-delivery-option-button"]',
    'button:has-text("Continue to payment")',
    'button:has-text("Continue to review")',
    'button:has-text("Continue")',
  ];

  for (const selector of submitCandidates) {
    const button = page.locator(selector).first();
    const visible = await button
      .isVisible({ timeout: 5000 })
      .catch(() => false);

    if (visible) {
      await button.waitFor({ state: "visible", timeout: 5000 });

      await page
        .waitForFunction((selector) => {
          const button = document.querySelector(
            selector,
          ) as HTMLButtonElement | null;
          return button && !button.disabled;
        }, selector)
        .catch(() => {});

      console.log(`Submitting delivery with: ${selector}`);
      await button.click({ force: true });

      await page.waitForLoadState("networkidle").catch(() => {});
      await wait(page, 3000);
      return;
    }
  }

  const textClicked =
    (await clickText(page, /continue to payment/i, 5000)) ||
    (await clickText(page, /continue to review/i, 5000)) ||
    (await clickText(page, /continue/i, 5000));

  if (textClicked) {
    await page.waitForLoadState("networkidle").catch(() => {});
    await wait(page, 3000);
    return;
  }

  await page.screenshot({
    path: "delivery-submit-not-found.png",
    fullPage: true,
  });
  throw new Error("Could not submit delivery step");
}

async function choosePayment(page: Page) {
  console.log("Choosing payment");

  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 3000);

  const manualPaymentText = page.getByText(/manual payment/i).first();
  const manualPaymentVisible = await manualPaymentText
    .isVisible({ timeout: 8000 })
    .catch(() => false);

  if (!manualPaymentVisible) {
    await page.screenshot({
      path: "payment-method-not-found.png",
      fullPage: true,
    });
    throw new Error("Manual Payment option is not visible");
  }

  console.log("Selecting Manual Payment");

  await manualPaymentText.scrollIntoViewIfNeeded().catch(() => {});
  await manualPaymentText.click({ force: true }).catch(async () => {
    const radio = page.locator('input[type="radio"]').last();
    await radio.click({ force: true });
  });

  await wait(page, 1500);

  const continueSelectors = [
    '[data-testid="submit-payment-button"]',
    'button:has-text("Continue to review")',
    'button:has-text("Continue")',
  ];

  for (const selector of continueSelectors) {
    const button = page.locator(selector).first();
    const visible = await button
      .isVisible({ timeout: 5000 })
      .catch(() => false);

    if (visible) {
      await button.scrollIntoViewIfNeeded().catch(() => {});

      await page
        .waitForFunction((selector) => {
          const button = document.querySelector(
            selector,
          ) as HTMLButtonElement | null;
          return button && !button.disabled;
        }, selector)
        .catch(() => {});

      console.log(`Submitting payment with: ${selector}`);
      await button.click({ force: true });

      await page.waitForLoadState("networkidle").catch(() => {});
      await wait(page, 4000);
      return;
    }
  }

  const textClicked =
    (await clickText(page, /continue to review/i, 8000)) ||
    (await clickText(page, /continue/i, 8000));

  if (textClicked) {
    await page.waitForLoadState("networkidle").catch(() => {});
    await wait(page, 4000);
    return;
  }

  await page.screenshot({
    path: "payment-submit-not-found.png",
    fullPage: true,
  });
  throw new Error("Could not submit payment step");
}

async function placeOrder(page: Page) {
  console.log("Placing order");

  await page.waitForLoadState("networkidle").catch(() => {});
  await wait(page, 4000);

  const placeOrderSelectors = [
    '[data-testid="submit-order-button"]',
    '[data-testid="place-order-button"]',
    'button:has-text("Place order")',
    'button:has-text("Complete order")',
  ];

  for (const selector of placeOrderSelectors) {
    const button = page.locator(selector).first();
    const visible = await button
      .isVisible({ timeout: 8000 })
      .catch(() => false);

    if (visible) {
      await button.scrollIntoViewIfNeeded().catch(() => {});

      await page
        .waitForFunction((selector) => {
          const button = document.querySelector(
            selector,
          ) as HTMLButtonElement | null;
          return button && !button.disabled;
        }, selector)
        .catch(() => {});

      console.log(`Clicking place order with: ${selector}`);
      await button.click({ force: true });

      await page.waitForLoadState("networkidle").catch(() => {});
      await wait(page, 8000);
      return;
    }
  }

  const clicked =
    (await clickText(page, /place order/i, 8000)) ||
    (await clickText(page, /complete order/i, 8000));

  if (clicked) {
    await page.waitForLoadState("networkidle").catch(() => {});
    await wait(page, 8000);
    return;
  }

  await page.screenshot({ path: "place-order-not-found.png", fullPage: true });
  throw new Error("Could not find Place order button");
}

async function purchase(page: Page) {
  await fillAddress(page);
  await chooseDelivery(page);
  await choosePayment(page);
  await placeOrder(page);
}

async function runScenario(page: Page, scenario: Scenario) {
  console.log(`Scenario: ${scenario}`);

  await openProduct(page, scenario);

  if (scenario === "browse_only" || scenario === "product_compare") {
    await wait(page, 3000);
    return;
  }

  await addToCart(page);

  if (scenario === "cart_abandonment") {
    await wait(page, 4000);
    return;
  }

  await beginCheckout(page, scenario);

  if (scenario === "checkout_abandonment") {
    await wait(page, 4000);
    return;
  }

  await purchase(page);
  await wait(page, 5000);
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    slowMo: 0,
  });

  for (let i = 0; i < RUNS; i++) {
    const scenario = pickScenario();
    const context = await browser.newContext();
    await context.addInitScript(
      ({ trafficType, testBatch, scenarioName }) => {
        window.sessionStorage.setItem("traffic_type", trafficType);
        window.sessionStorage.setItem("test_batch", testBatch);
        window.sessionStorage.setItem("scenario", scenarioName);
      },
      {
        trafficType: TRAFFIC_TYPE,
        testBatch: TEST_BATCH,
        scenarioName: scenario,
      },
    );
    const page = await context.newPage();

    try {
      console.log(`Run ${i + 1}/${RUNS}: ${scenario}`);
      await runScenario(page, scenario);
    } catch (error) {
      console.error(`Scenario failed: ${scenario}`, error);

      await page.screenshot({
        path: `scenario-failed-${scenario}-${Date.now()}.png`,
        fullPage: true,
      });
    } finally {
      await context.close();
    }
  }

  await browser.close();
}

main();
