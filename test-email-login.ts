import 'dotenv/config';
import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

async function testEmailLogin() {
  const baseUrl = process.env.BASE_URL || 'https://medjourne.com';
  const screenshotsDir = process.env.SCREENSHOTS_DIR || './screenshots';

  // Ensure screenshots directory exists
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  console.log(`Testing email login flow on: ${baseUrl}/login`);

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
    // Navigate to login page
    console.log('Navigating to login page...');
    await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle', { timeout: 15000 });

    // Capture initial login page screenshot
    const initialTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const initialFilename = `login-initial-${initialTimestamp}.png`;
    const initialFilepath = path.join(screenshotsDir, initialFilename);
    await page.screenshot({ path: initialFilepath, fullPage: true });
    console.log(`Initial login page screenshot: ${initialFilepath}`);

    // Look for "Sign in with email instead" button
    console.log('Looking for "Sign in with email instead" button...');
    
    const emailButtonSelectors = [
      'text=Sign in with email instead',
      'text=sign in with email instead',
      'text=Email',
      'text=email',
      'button:has-text("email")',
      '[data-testid="email-login"]',
    ];

    let emailButtonFound = false;
    for (const selector of emailButtonSelectors) {
      try {
        const element = await page.waitForSelector(selector, { timeout: 3000 });
        if (element) {
          console.log(`Found email button with selector: ${selector}`);
          await element.click();
          emailButtonFound = true;
          break;
        }
      } catch (e) {
        continue;
      }
    }

    if (!emailButtonFound) {
      console.log('Could not find "Sign in with email instead" button');
      console.log('Checking if email form is already visible...');
      
      // Check if email form is already visible
      const emailInputs = await page.$$('input[type="email"]');
      if (emailInputs.length > 0) {
        console.log('Email form is already visible');
      } else {
        throw new Error('Could not find email login option');
      }
    }

    // Wait for form to appear
    await page.waitForLoadState('networkidle', { timeout: 10000 });

    // Capture screenshot of email login form
    const formTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const formFilename = `login-email-form-${formTimestamp}.png`;
    const formFilepath = path.join(screenshotsDir, formFilename);
    await page.screenshot({ path: formFilepath, fullPage: true });
    console.log(`Email login form screenshot: ${formFilepath}`);

    // Identify all form fields
    console.log('Identifying email login form fields...');
    
    const formFields = await page.$$eval('input', (inputs) => {
      return inputs.map((input: any) => ({
        type: input.type,
        name: input.name,
        id: input.id,
        placeholder: input.placeholder,
        required: input.required,
        visible: input.offsetParent !== null,
        autocomplete: input.autocomplete,
      })).filter((field: any) => field.visible && field.type !== 'hidden');
    });

    console.log('Form fields found:');
    console.log(JSON.stringify(formFields, null, 2));

    // Check for buttons
    const buttons = await page.$$eval('button', (buttons) => {
      return buttons.map((btn: any) => ({
        text: btn.textContent?.trim(),
        type: btn.type,
        disabled: btn.disabled,
        visible: btn.offsetParent !== null,
      })).filter((btn: any) => btn.visible);
    });

    console.log('Buttons found:');
    console.log(JSON.stringify(buttons, null, 2));

    // Check for any additional text or instructions
    let formText = '';
    try {
      const formElement = await page.$('form');
      if (formElement) {
        formText = await formElement.innerText();
      } else {
        formText = await page.innerText('body');
      }
    } catch (e) {
      formText = await page.innerText('body');
    }

    console.log('\nForm content preview:');
    console.log(formText.substring(0, 500));

    console.log('\n✅ Email login analysis completed successfully');

    // Summary
    console.log('\n=== SUMMARY ===');
    console.log('Required Information for Email Login:');
    formFields.forEach((field: any) => {
      console.log(`- ${field.type.toUpperCase()}: ${field.placeholder || field.name || field.id || '(no label)'} ${field.required ? '(Required)' : ''}`);
    });

  } catch (error) {
    console.error('❌ Error during email login test:', error);
    
    // Capture screenshot on error
    const errorTimestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const errorFilename = `login-error-${errorTimestamp}.png`;
    const errorFilepath = path.join(screenshotsDir, errorFilename);
    await page.screenshot({ path: errorFilepath, fullPage: true });
    console.log(`Error screenshot saved to: ${errorFilepath}`);
    
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

testEmailLogin().catch((error) => {
  console.error('Test failed:', error);
  process.exit(1);
});
