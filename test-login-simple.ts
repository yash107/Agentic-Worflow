import { chromium } from 'playwright';

async function testLogin() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    console.log('🚀 Starting login test...');
    
    // Navigate to login page
    console.log('📍 Navigating to https://medjourne.com/login');
    await page.goto('https://medjourne.com/login', { waitUntil: 'networkidle' });
    await page.screenshot({ path: './screenshots/01-login-page.png', fullPage: true });
    console.log('✅ Screenshot saved: 01-login-page.png');

    // Wait a bit for page to load
    await page.waitForTimeout(2000);

    // Look for "Sign in with email instead" button
    console.log('🔍 Looking for "Sign in with email instead" button...');
    const emailInsteadElements = await page.locator('text=Sign in with email instead').all();
    console.log(`Found ${emailInsteadElements.length} elements with text "Sign in with email instead"`);
    
    if (emailInsteadElements.length > 0) {
      console.log('✅ Found "Sign in with email instead" button');
      await emailInsteadElements[0].click();
      await page.waitForTimeout(2000);
      await page.screenshot({ path: './screenshots/02-after-email-click.png', fullPage: true });
      console.log('✅ Screenshot saved: 02-after-email-click.png');
    }

    // Look for "Password" button
    console.log('🔍 Looking for "Password" button...');
    const passwordElements = await page.locator('text=Password').all();
    console.log(`Found ${passwordElements.length} elements with text "Password"`);
    
    if (passwordElements.length > 0) {
      console.log('✅ Found "Password" button');
      await passwordElements[0].click();
      await page.waitForTimeout(3000);
      await page.screenshot({ path: './screenshots/03-after-password-click.png', fullPage: true });
      console.log('✅ Screenshot saved: 03-after-password-click.png');
    }

    // Log all inputs on the page
    console.log('🔍 Scanning all inputs on page...');
    const allInputs = await page.locator('input').all();
    console.log(`Found ${allInputs.length} total inputs`);
    
    for (let i = 0; i < allInputs.length; i++) {
      const input = allInputs[i];
      const type = await input.getAttribute('type');
      const placeholder = await input.getAttribute('placeholder');
      const id = await input.getAttribute('id');
      const name = await input.getAttribute('name');
      const className = await input.getAttribute('class');
      const isVisible = await input.isVisible();
      
      console.log(`Input ${i}: type=${type}, placeholder=${placeholder}, id=${id}, name=${name}, visible=${isVisible}`);
      console.log(`  class: ${className}`);
    }

    // Try to find email input using the specific CSS class
    console.log('🔍 Trying specific CSS class selector...');
    try {
      const emailInput = page.locator('input[class*="w-full"][class*="px-[15px]"][class*="py-[13px]"]').first();
      const isVisible = await emailInput.isVisible();
      console.log(`Email input with specific class visible: ${isVisible}`);
      
      if (isVisible) {
        console.log('✅ Found email input with specific class');
        await emailInput.fill('authpilot@medjourne.com');
        console.log('✅ Filled email');
        await page.waitForTimeout(1000);
        await page.screenshot({ path: './screenshots/04-email-filled.png', fullPage: true });
        console.log('✅ Screenshot saved: 04-email-filled.png');
      }
    } catch (e) {
      console.log(`❌ Specific class selector failed: ${e}`);
    }

    // Try type="email" fallback
    console.log('🔍 Trying type="email" selector...');
    try {
      const emailInput = page.locator('input[type="email"]').first();
      const isVisible = await emailInput.isVisible();
      console.log(`Email input with type="email" visible: ${isVisible}`);
      
      if (isVisible) {
        console.log('✅ Found email input with type="email"');
        await emailInput.fill('authpilot@medjourne.com');
        console.log('✅ Filled email');
        await page.waitForTimeout(1000);
        await page.screenshot({ path: './screenshots/05-email-filled-type.png', fullPage: true });
        console.log('✅ Screenshot saved: 05-email-filled-type.png');
      }
    } catch (e) {
      console.log(`❌ type="email" selector failed: ${e}`);
    }

    // Try password input
    console.log('🔍 Trying password input...');
    try {
      const passwordInput = page.locator('input[type="password"]').first();
      const isVisible = await passwordInput.isVisible();
      console.log(`Password input visible: ${isVisible}`);
      
      if (isVisible) {
        console.log('✅ Found password input');
        await passwordInput.fill('TestAgent@1234');
        console.log('✅ Filled password');
        await page.waitForTimeout(1000);
        await page.screenshot({ path: './screenshots/06-password-filled.png', fullPage: true });
        console.log('✅ Screenshot saved: 06-password-filled.png');
      }
    } catch (e) {
      console.log(`❌ Password selector failed: ${e}`);
    }

    // Look for submit button
    console.log('🔍 Looking for submit button...');
    const allButtons = await page.locator('button').all();
    console.log(`Found ${allButtons.length} buttons`);
    
    for (let i = 0; i < allButtons.length; i++) {
      const button = allButtons[i];
      const text = await button.textContent();
      const className = await button.getAttribute('class');
      const isVisible = await button.isVisible();
      
      console.log(`Button ${i}: text="${text}", visible=${isVisible}`);
      console.log(`  class: ${className}`);
    }

    // Try clicking "Sign in →" button
    console.log('🔍 Looking for "Sign in →" button...');
    try {
      const signInButton = page.locator('button:has-text("Sign in →")').first();
      const isVisible = await signInButton.isVisible();
      console.log(`"Sign in →" button visible: ${isVisible}`);
      
      if (isVisible) {
        console.log('✅ Found "Sign in →" button');
        await signInButton.click();
        console.log('✅ Clicked "Sign in →" button');
        await page.waitForTimeout(3000);
        await page.screenshot({ path: './screenshots/07-after-submit.png', fullPage: true });
        console.log('✅ Screenshot saved: 07-after-submit.png');
        
        // Report current page
        const currentUrl = page.url();
        console.log(`📍 Current URL after submit: ${currentUrl}`);
        const pageTitle = await page.title();
        console.log(`📍 Page title: ${pageTitle}`);
      }
    } catch (e) {
      console.log(`❌ "Sign in →" button selector failed: ${e}`);
    }

    console.log('🎯 Test complete. Check screenshots in ./screenshots/');
    
    // Keep browser open for manual inspection
    console.log('⏳ Keeping browser open for 30 seconds for manual inspection...');
    await page.waitForTimeout(30000);
    
  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await browser.close();
  }
}

testLogin();
