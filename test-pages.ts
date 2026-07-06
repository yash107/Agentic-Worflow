import 'dotenv/config';
import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

interface PageAnalysis {
  url: string;
  title: string;
  status: number;
  loadTime: number;
  screenshotPath: string;
  formFields: any[];
  consoleErrors: string[];
  uiIssues: string[];
  contentSummary: string;
}

async function analyzePage(page: Page, url: string, screenshotsDir: string): Promise<PageAnalysis> {
  console.log(`\n=== Analyzing: ${url} ===`);
  
  const startTime = Date.now();
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle', { timeout: 15000 });
  const loadTime = Date.now() - startTime;

  const status = response?.status() || 0;
  const title = await page.title();

  // Capture screenshot
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const pageName = url.split('/').pop() || 'page';
  const filename = `${pageName}-${timestamp}.png`;
  const screenshotPath = path.join(screenshotsDir, filename);
  await page.screenshot({ path: screenshotPath, fullPage: true });

  // Collect console errors
  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  // Analyze form fields
  const formFields = await page.$$eval('input', (inputs) => {
    return inputs.map((input: any) => ({
      type: input.type,
      name: input.name,
      id: input.id,
      placeholder: input.placeholder,
      required: input.required,
      visible: input.offsetParent !== null,
    })).filter((field: any) => field.type !== 'hidden' && field.visible);
  });

  // Check for buttons
  const buttons = await page.$$eval('button', (buttons) => {
    return buttons.map((btn: any) => ({
      text: btn.textContent?.trim(),
      type: btn.type,
      disabled: btn.disabled,
      visible: btn.offsetParent !== null,
    })).filter((btn: any) => btn.visible);
  });

  // Check for broken images
  const brokenImages = await page.$$eval('img', (images) => {
    return images.filter((img: any) => !img.complete || img.naturalWidth === 0).length;
  });

  // Check for empty containers
  const emptyContainers = await page.$$eval('div, section, article, main', (containers) => {
    let emptyCount = 0;
    containers.forEach((container: any) => {
      if (container.children.length === 0 && container.textContent.trim().length < 10) {
        emptyCount++;
      }
    });
    return emptyCount;
  });

  // Check page content
  const bodyText = await page.innerText('body');
  const contentSummary = bodyText.substring(0, 500);

  // Identify UI issues
  const uiIssues: string[] = [];

  if (status >= 400) {
    uiIssues.push(`HTTP Error: ${status}`);
  }

  if (brokenImages > 0) {
    uiIssues.push(`${brokenImages} broken images detected`);
  }

  if (emptyContainers > 5) {
    uiIssues.push(`${emptyContainers} empty containers detected (possible layout issues)`);
  }

  if (bodyText.length < 50) {
    uiIssues.push('Page appears to be blank or nearly blank');
  }

  if (consoleErrors.length > 0) {
    uiIssues.push(`${consoleErrors.length} console errors detected`);
  }

  if (formFields.length > 0) {
    const fieldsWithoutPlaceholders = formFields.filter((f: any) => !f.placeholder);
    if (fieldsWithoutPlaceholders.length > 0) {
      uiIssues.push(`${fieldsWithoutPlaceholders.length} form fields without placeholders`);
    }
  }

  if (buttons.length === 0 && formFields.length > 0) {
    uiIssues.push('Form detected but no submit button found');
  }

  console.log(`Status: ${status}`);
  console.log(`Title: ${title}`);
  console.log(`Load time: ${loadTime}ms`);
  console.log(`Form fields: ${formFields.length}`);
  console.log(`Buttons: ${buttons.length}`);
  console.log(`Console errors: ${consoleErrors.length}`);
  console.log(`UI issues: ${uiIssues.length}`);

  return {
    url,
    title,
    status,
    loadTime,
    screenshotPath,
    formFields,
    consoleErrors,
    uiIssues,
    contentSummary,
  };
}

async function testPages() {
  const baseUrl = 'https://www.medjourne.com';
  const pagesToTest = [
    `${baseUrl}/signup`,
    `${baseUrl}/login`,
    `${baseUrl}/about`,
  ];
  const screenshotsDir = process.env.SCREENSHOTS_DIR || './screenshots';

  // Ensure screenshots directory exists
  if (!fs.existsSync(screenshotsDir)) {
    fs.mkdirSync(screenshotsDir, { recursive: true });
  }

  console.log(`Testing ${pagesToTest.length} pages...`);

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

  const results: PageAnalysis[] = [];

  try {
    for (const url of pagesToTest) {
      try {
        const analysis = await analyzePage(page, url, screenshotsDir);
        results.push(analysis);
      } catch (error) {
        console.error(`Error analyzing ${url}:`, error);
        results.push({
          url,
          title: 'Error',
          status: 0,
          loadTime: 0,
          screenshotPath: '',
          formFields: [],
          consoleErrors: [],
          uiIssues: [`Failed to load page: ${error}`],
          contentSummary: '',
        });
      }
    }

    // Print summary
    console.log('\n\n=== SUMMARY ===');
    console.log('='.repeat(80));
    
    results.forEach((result, index) => {
      console.log(`\n${index + 1}. ${result.url}`);
      console.log(`   Title: ${result.title}`);
      console.log(`   Status: ${result.status}`);
      console.log(`   Load Time: ${result.loadTime}ms`);
      console.log(`   Screenshot: ${result.screenshotPath}`);
      
      if (result.formFields.length > 0) {
        console.log(`   Form Fields:`);
        result.formFields.forEach((field: any) => {
          console.log(`     - ${field.type}${field.name ? ` (name: ${field.name})` : ''}${field.placeholder ? ` [placeholder: ${field.placeholder}]` : ''}`);
        });
      }

      if (result.uiIssues.length > 0) {
        console.log(`   UI Issues:`);
        result.uiIssues.forEach((issue) => {
          console.log(`     ⚠️  ${issue}`);
        });
      } else {
        console.log(`   ✅ No UI issues detected`);
      }

      if (result.consoleErrors.length > 0) {
        console.log(`   Console Errors:`);
        result.consoleErrors.forEach((error) => {
          console.log(`     - ${error}`);
        });
      }

      console.log(`   Content Preview: ${result.contentSummary.substring(0, 100)}...`);
    });

    // Save detailed report
    const reportPath = path.join(screenshotsDir, 'page-analysis-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));
    console.log(`\n\nDetailed report saved to: ${reportPath}`);

  } finally {
    await context.close();
    await browser.close();
  }
}

testPages().catch((error) => {
  console.error('Test failed:', error);
  process.exit(1);
});
