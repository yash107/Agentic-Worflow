import 'dotenv/config';
import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

async function testHomepage() {
  const baseUrl = process.env.BASE_URL || 'https://medjourne.com';
  const screenshotsDir = process.env.SCREENSHOTS_DIR || './screenshots';

  // Ensure screenshots directory exists
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  console.log(`Testing homepage: ${baseUrl}`);

  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
  });

  const page = await context.newPage();

  try {
    console.log('Navigating to homepage...');
    const startTime = Date.now();

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    
    // Wait for network idle to ensure page is fully loaded
    await page.waitForLoadState('networkidle', { timeout: 15000 });

    const loadTime = Date.now() - startTime;
    console.log(`Page loaded in ${loadTime}ms`);

    // Get page title and URL
    const title = await page.title();
    const url = page.url();
    console.log(`Page title: ${title}`);
    console.log(`Final URL: ${url}`);

    // Capture screenshot of homepage first
    const homepageTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const homepageFilename = `homepage-${homepageTimestamp}.png`;
    const homepageFilepath = path.join(screenshotsDir, homepageFilename);
    await page.screenshot({ path: homepageFilepath, fullPage: true });
    console.log(`Homepage screenshot saved to: ${homepageFilepath}`);

    // Look for "already have an account" link/button
    console.log('Looking for "already have an account" link...');
    
    // Try different possible selectors for the login link
    const loginSelectors = [
      'text=already have an account',
      'text=Already have an account',
      'text=Login',
      'a[href*="login"]',
      'button:has-text("Login")',
      '[data-testid="login-link"]',
    ];

    let loginLinkFound = false;
    for (const selector of loginSelectors) {
      try {
        const element = await page.waitForSelector(selector, { timeout: 3000 });
        if (element) {
          console.log(`Found login link with selector: ${selector}`);
          await element.click();
          loginLinkFound = true;
          break;
        }
      } catch (e) {
        // Try next selector
        continue;
      }
    }

    if (!loginLinkFound) {
      throw new Error('Could not find "already have an account" link');
    }

    // Wait for navigation to login page
    await page.waitForLoadState('networkidle', { timeout: 15000 });
    console.log('Navigated to login page');
    console.log(`Login page URL: ${page.url()}`);

    // Capture screenshot of login page
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `login-page-${timestamp}.png`;
    const filepath = path.join(screenshotsDir, filename);

    await page.screenshot({ path: filepath, fullPage: true });
    console.log(`Login page screenshot saved to: ${filepath}`);

    // Identify form fields
    console.log('Identifying login form fields...');
    
    const formFields = await page.$$eval('input', (inputs) => {
      return inputs.map((input: any) => ({
        type: input.type,
        name: input.name,
        id: input.id,
        placeholder: input.placeholder,
        required: input.required,
      })).filter((field: any) => field.type !== 'hidden');
    });

    console.log('Login form fields identified:');
    console.log(JSON.stringify(formFields, null, 2));

    console.log('✅ Login page analysis completed successfully');
  } catch (error) {
    console.error('❌ Error during homepage test:', error);
    
    // Capture screenshot on error
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `homepage-error-${timestamp}.png`;
    const filepath = path.join(screenshotsDir, filename);
    await page.screenshot({ path: filepath, fullPage: true });
    console.log(`Error screenshot saved to: ${filepath}`);
    
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

testHomepage().catch((error) => {
  console.error('Test failed:', error);
  process.exit(1);
});
