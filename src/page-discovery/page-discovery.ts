import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { AIAnalyzer } from '../ai-analyzer/ai-analyzer';

export interface DiscoveredPage {
  url: string;
  title: string;
  type: 'navigation' | 'action' | 'form' | 'api';
  selector?: string;
  description?: string;
  accessible: boolean;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  loadTime?: number;
  error?: string;
  screenshotPath?: string;
  aiAnalysis?: any;
}

export class PageDiscovery {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private baseUrl: string;
  private screenshotsDir: string;
  private discoveredPages: Map<string, DiscoveredPage> = new Map();
  private eventCallback?: (event: any) => void;
  private aiAnalyzer: AIAnalyzer;

  constructor(baseUrl: string, screenshotsDir: string = './screenshots') {
    this.baseUrl = baseUrl;
    this.screenshotsDir = screenshotsDir;
    this.aiAnalyzer = new AIAnalyzer();
    this.ensureScreenshotsDir();
  }

  private ensureScreenshotsDir(): void {
    if (!fs.existsSync(this.screenshotsDir)) {
      fs.mkdirSync(this.screenshotsDir, { recursive: true });
    }
  }

  setEventCallback(callback: (event: any) => void): void {
    this.eventCallback = callback;
  }

  private emitEvent(event: any): void {
    if (this.eventCallback) {
      this.eventCallback(event);
    }
  }

  async initialize(): Promise<void> {
    this.browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    this.context = await this.browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    });

    this.page = await this.context.newPage();
  }

  async login(email: string, password: string): Promise<boolean> {
    if (!this.page) throw new Error('Page not initialized');

    try {
      this.emitEvent({ type: 'login_start', message: 'Starting login process...' });

      // Step 1: Navigate directly to login page
      this.emitEvent({ type: 'login_step', message: 'Navigating to login page...' });
      await this.page.goto(`${this.baseUrl}/login`, { waitUntil: 'domcontentloaded' });
      await this.page.waitForLoadState('networkidle', { timeout: 15000 });
      
      // Take screenshot for debugging
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const screenshotPath = `${this.screenshotsDir}/login-page-${timestamp}.png`;
      await this.page.screenshot({ path: screenshotPath, fullPage: true });
      this.emitEvent({ type: 'login_step', message: `Screenshot saved: ${screenshotPath}` });

      // Step 2: Click "Sign in with email instead" button
      this.emitEvent({ type: 'login_step', message: 'Looking for "Sign in with email instead" button...' });
      try {
        const emailInsteadButton = await this.page.locator('text=Sign in with email instead').first();
        if (await emailInsteadButton.isVisible()) {
          this.emitEvent({ type: 'login_step', message: 'Found "Sign in with email instead" button' });
          
          // Screenshot before click
          const timestampBefore = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotBefore = `${this.screenshotsDir}/before-email-click-${timestampBefore}.png`;
          await this.page.screenshot({ path: screenshotBefore, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotBefore, action: 'before_email_click' });
          
          await emailInsteadButton.click();
          this.emitEvent({ type: 'login_step', message: 'Clicked "Sign in with email instead"' });
          
          // Wait for the options to appear
          await this.page.waitForTimeout(2000);
          
          // Take screenshot after clicking email button
          const timestampAfter = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotAfter = `${this.screenshotsDir}/after-email-button-click-${timestampAfter}.png`;
          await this.page.screenshot({ path: screenshotAfter, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotAfter, action: 'after_email_click' });
        }
      } catch (e) {
        this.emitEvent({ type: 'login_step', message: 'Could not find "Sign in with email instead" button, continuing...' });
      }

      // Step 3: Click "Password" button (select password instead of OTP)
      this.emitEvent({ type: 'login_step', message: 'Looking for "Password" button...' });
      try {
        const passwordButton = await this.page.locator('text=Password').first();
        if (await passwordButton.isVisible()) {
          this.emitEvent({ type: 'login_step', message: 'Found "Password" button' });
          
          // Screenshot before click
          const timestampBefore = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotBefore = `${this.screenshotsDir}/before-password-click-${timestampBefore}.png`;
          await this.page.screenshot({ path: screenshotBefore, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotBefore, action: 'before_password_click' });
          
          await passwordButton.click();
          this.emitEvent({ type: 'login_step', message: 'Clicked "Password" button' });
          
          // Wait for the form to appear
          await this.page.waitForTimeout(3000);
          
          // Take screenshot after clicking password button
          const timestampAfter = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotAfter = `${this.screenshotsDir}/after-password-button-click-${timestampAfter}.png`;
          await this.page.screenshot({ path: screenshotAfter, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotAfter, action: 'after_password_click' });
        }
      } catch (e) {
        this.emitEvent({ type: 'login_step', message: 'Could not find "Password" button, continuing...' });
      }

      // Step 4: Fill email using specific CSS class
      this.emitEvent({ type: 'login_step', message: 'Looking for email input with specific class...' });
      
      // First, log all inputs on the page for debugging
      const allInputs = await this.page.locator('input').all();
      this.emitEvent({ type: 'login_step', message: `Found ${allInputs.length} total inputs on page` });
      
      for (let i = 0; i < allInputs.length; i++) {
        const input = allInputs[i];
        const inputType = await input.getAttribute('type');
        const inputClass = await input.getAttribute('class');
        const inputPlaceholder = await input.getAttribute('placeholder');
        const inputId = await input.getAttribute('id');
        const inputName = await input.getAttribute('name');
        const isVisible = await input.isVisible();
        
        this.emitEvent({ type: 'login_step', message: `Input ${i}: type=${inputType}, class=${inputClass}, placeholder=${inputPlaceholder}, id=${inputId}, name=${inputName}, visible=${isVisible}` });
      }
      
      try {
        // Use the specific CSS class for email input
        const emailInput = await this.page.locator('input[class*="w-full"][class*="px-[15px]"][class*="py-[13px]"]').first();
        if (await emailInput.isVisible()) {
          // Screenshot before filling email
          const timestampBefore = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotBefore = `${this.screenshotsDir}/before-email-fill-${timestampBefore}.png`;
          await this.page.screenshot({ path: screenshotBefore, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotBefore, action: 'before_email_fill' });
          
          await emailInput.fill(email);
          this.emitEvent({ type: 'login_step', message: 'Filled email input using specific CSS class' });
          
          // Screenshot after filling email
          const timestampAfter = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotAfter = `${this.screenshotsDir}/after-email-fill-${timestampAfter}.png`;
          await this.page.screenshot({ path: screenshotAfter, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotAfter, action: 'after_email_fill' });
        } else {
          throw new Error('Email input with specific class not visible');
        }
      } catch (e) {
        this.emitEvent({ type: 'login_step', message: `Could not find email with specific class: ${e}, trying fallback...` });
        
        // Fallback 1: try type="email"
        try {
          const emailInput = await this.page.locator('input[type="email"]').first();
          if (await emailInput.isVisible()) {
            await emailInput.fill(email);
            this.emitEvent({ type: 'login_step', message: 'Filled email input using type="email" fallback' });
          } else {
            throw new Error('type="email" input not visible');
          }
        } catch (e2) {
          this.emitEvent({ type: 'login_step', message: `Could not find email with type="email": ${e2}, trying second fallback...` });
          
          // Fallback 2: try any input with placeholder containing "email"
          try {
            const emailInput = await this.page.locator('input[placeholder*="email" i]').first();
            if (await emailInput.isVisible()) {
              await emailInput.fill(email);
              this.emitEvent({ type: 'login_step', message: 'Filled email input using placeholder fallback' });
            } else {
              throw new Error('placeholder="email" input not visible');
            }
          } catch (e3) {
            this.emitEvent({ type: 'login_step', message: `Could not find email with placeholder: ${e3}, trying third fallback...` });
            
            // Fallback 3: try the first visible input that's not password
            for (const input of allInputs) {
              const inputType = await input.getAttribute('type');
              const isVisible = await input.isVisible();
              if (isVisible && inputType !== 'password') {
                await input.fill(email);
                this.emitEvent({ type: 'login_step', message: 'Filled first visible non-password input as email' });
                break;
              }
            }
          }
        }
      }

      // Step 5: Fill password using specific CSS class
      this.emitEvent({ type: 'login_step', message: 'Looking for password input with specific class...' });
      try {
        // Use the specific CSS class for password input (same as email but type="password")
        const passwordInput = await this.page.locator('input[type="password"][class*="w-full"][class*="px-[15px]"][class*="py-[13px]"]').first();
        if (await passwordInput.isVisible()) {
          // Screenshot before filling password
          const timestampBefore = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotBefore = `${this.screenshotsDir}/before-password-fill-${timestampBefore}.png`;
          await this.page.screenshot({ path: screenshotBefore, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotBefore, action: 'before_password_fill' });
          
          await passwordInput.fill(password);
          this.emitEvent({ type: 'login_step', message: 'Filled password input using specific CSS class' });
          
          // Screenshot after filling password
          const timestampAfter = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotAfter = `${this.screenshotsDir}/after-password-fill-${timestampAfter}.png`;
          await this.page.screenshot({ path: screenshotAfter, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotAfter, action: 'after_password_fill' });
        } else {
          throw new Error('Password input with specific class not visible');
        }
      } catch (e) {
        this.emitEvent({ type: 'login_step', message: `Could not find password with specific class: ${e}, trying fallback...` });
        
        // Fallback: try type="password"
        const passwordInput = await this.page.locator('input[type="password"]').first();
        if (await passwordInput.isVisible()) {
          await passwordInput.fill(password);
          this.emitEvent({ type: 'login_step', message: 'Filled password input using type="password" fallback' });
        } else {
          throw new Error('Could not find password input field');
        }
      }

      // Step 6: Submit form using specific CSS class for button
      this.emitEvent({ type: 'login_step', message: 'Looking for submit button with specific class...' });
      try {
        // Use the "Sign in →" button
        const submitButton = await this.page.locator('button:has-text("Sign in →")').first();
        if (await submitButton.isVisible()) {
          // Screenshot before clicking submit
          const timestampBefore = new Date().toISOString().replace(/[:.]/g, '-');
          const screenshotBefore = `${this.screenshotsDir}/before-submit-click-${timestampBefore}.png`;
          await this.page.screenshot({ path: screenshotBefore, fullPage: true });
          this.emitEvent({ type: 'screenshot', path: screenshotBefore, action: 'before_submit_click' });
          
          await submitButton.click();
          this.emitEvent({ type: 'login_step', message: 'Clicked "Sign in →" button' });
        } else {
          throw new Error('Submit button with specific class not visible');
        }
      } catch (e) {
        this.emitEvent({ type: 'login_step', message: `Could not find button with specific class: ${e}, trying fallback...` });
        
        // Fallback: try to find any button with login/sign in text
        const submitButtons = await this.page.locator('button').all();
        let clickedSubmit = false;
        
        for (const button of submitButtons) {
          const buttonText = await button.textContent();
          
          if (buttonText?.toLowerCase().includes('google')) {
            continue;
          }
          
          if (buttonText?.toLowerCase().includes('login') || 
              buttonText?.toLowerCase().includes('sign in') ||
              buttonText?.toLowerCase().includes('continue')) {
            await button.click();
            this.emitEvent({ type: 'login_step', message: `Clicked button: ${buttonText} (fallback)` });
            clickedSubmit = true;
            break;
          }
        }

        if (!clickedSubmit) {
          await this.page.keyboard.press('Enter');
          this.emitEvent({ type: 'login_step', message: 'Pressed Enter to submit (fallback)' });
        }
      }

      // Wait for navigation - use timeout like test script
      this.emitEvent({ type: 'login_step', message: 'Waiting for navigation...' });
      await this.page.waitForTimeout(5000);

      // Take screenshot after submission
      const timestamp4 = new Date().toISOString().replace(/[:.]/g, '-');
      const screenshotPath4 = `${this.screenshotsDir}/after-submit-${timestamp4}.png`;
      await this.page.screenshot({ path: screenshotPath4, fullPage: true });
      this.emitEvent({ type: 'login_step', message: `Screenshot after submit: ${screenshotPath4}` });

      // Check for error messages
      this.emitEvent({ type: 'login_step', message: 'Checking for error messages...' });
      const errorElements = await this.page.locator('text=/error|invalid|incorrect|wrong/i').all();
      if (errorElements.length > 0) {
        for (let i = 0; i < errorElements.length; i++) {
          const errorText = await errorElements[i].textContent();
          this.emitEvent({ type: 'login_step', message: `Found error text: ${errorText}` });
        }
      } else {
        this.emitEvent({ type: 'login_step', message: 'No error messages found' });
      }

      // Check if login was successful
      const currentUrl = this.page.url();
      this.emitEvent({ type: 'login_step', message: `Current URL after login: ${currentUrl}` });
      
      if (currentUrl.includes('/login') || currentUrl.includes('/signin')) {
        throw new Error('Login failed - still on login/signin page');
      }

      this.emitEvent({ type: 'login_success', message: 'Login successful' });
      return true;
    } catch (error) {
      this.emitEvent({ type: 'login_failed', error: String(error) });
      return false;
    }
  }

  async discoverPages(): Promise<DiscoveredPage[]> {
    if (!this.page) throw new Error('Page not initialized');

    this.emitEvent({ type: 'discovery_start', message: 'Starting page discovery...' });

    // Phase 1: Discover all URLs first
    await this.discoverMainNavigation();
    
    const pages = Array.from(this.discoveredPages.values());
    this.emitEvent({ type: 'discovery_complete', count: pages.length, pages });
    
    // Phase 2: Wait a moment for user to see discovered pages before analysis
    this.emitEvent({ type: 'url_discovery_complete', message: `URL discovery complete. ${pages.length} pages found. Starting analysis in 3 seconds...` });
    await this.page.waitForTimeout(3000);
    
    return pages;
  }

  private async discoverMainNavigation(): Promise<void> {
    if (!this.page) return;

    this.emitEvent({ type: 'discovery_phase', phase: 'main_navigation', message: 'Discovering main navigation links...' });

    // Focus on navigation links from sidebar and main nav
    const links = await this.page.$$eval('a[href]', (anchors) => {
      // @ts-ignore - Running in browser context
      return anchors.map((anchor) => ({
        // @ts-ignore - Running in browser context
        href: (anchor as HTMLAnchorElement).href,
        text: anchor.textContent?.trim() || '',
        selector: anchor.tagName.toLowerCase() + (anchor.id ? `#${anchor.id}` : '') + 
                  (anchor.className ? `.${anchor.className.split(' ').map((c: string) => c.replace(/([.:\/\[\]()])/g, '\\$1')).join('.')}` : ''),
        // Check if it's likely a main navigation link
        isMainNav: anchor.closest('nav') || 
                   anchor.closest('[role="navigation"]') ||
                   anchor.className?.includes('nav') ||
                   anchor.className?.includes('sidebar') ||
                   anchor.className?.includes('menu')
      })).filter((link: any) => 
        link.href && 
        !link.href.startsWith('javascript:') && 
        !link.href.startsWith('#') &&
        // @ts-ignore - Running in browser context
        link.href.startsWith(window.location.origin) &&
        link.isMainNav
      );
    });

    for (const link of links) {
      const url = new URL(link.href);
      const path = url.pathname + url.search;
      
      if (!this.discoveredPages.has(path)) {
        this.discoveredPages.set(path, {
          url: link.href,
          title: link.text || path,
          type: 'navigation',
          selector: link.selector,
          description: `Main navigation: ${link.text}`,
          accessible: true,
          status: 'pending',
        });
      }
    }
  }

  private escapeCssSelector(className: string): string {
    // Escape special characters in CSS class names
    return className.replace(/([.:\/\[\]()])/g, '\\$1');
  }

  private async discoverNavigationLinks(): Promise<void> {
    if (!this.page) return;

    this.emitEvent({ type: 'discovery_phase', phase: 'navigation_links', message: 'Discovering navigation links...' });

    const links = await this.page.$$eval('a[href]', (anchors) => {
      // @ts-ignore - Running in browser context
      return anchors.map((anchor) => ({
        // @ts-ignore - Running in browser context
        href: (anchor as HTMLAnchorElement).href,
        text: anchor.textContent?.trim() || '',
        selector: anchor.tagName.toLowerCase() + (anchor.id ? `#${anchor.id}` : '') + 
                  (anchor.className ? `.${anchor.className.split(' ').map((c: string) => c.replace(/([.:\/\[\]()])/g, '\\$1')).join('.')}` : '')
      })).filter((link: any) => 
        link.href && 
        !link.href.startsWith('javascript:') && 
        !link.href.startsWith('#') &&
        // @ts-ignore - Running in browser context
        link.href.startsWith(window.location.origin)
      );
    });

    for (const link of links) {
      const url = new URL(link.href);
      const path = url.pathname + url.search;
      
      if (!this.discoveredPages.has(path)) {
        this.discoveredPages.set(path, {
          url: link.href,
          title: link.text || path,
          type: 'navigation',
          selector: link.selector,
          description: `Navigation link: ${link.text}`,
          accessible: true,
          status: 'pending',
        });
      }
    }
  }

  private async discoverActionButtons(): Promise<void> {
    if (!this.page) return;

    this.emitEvent({ type: 'discovery_phase', phase: 'action_buttons', message: 'Discovering action buttons...' });

    const buttons = await this.page.$$eval('button, [role="button"]', (elements) => {
      return elements.map((el) => ({
        text: el.textContent?.trim() || '',
        selector: el.tagName.toLowerCase() + (el.id ? `#${el.id}` : '') + 
                  (el.className ? `.${el.className.split(' ').join('.')}` : ''),
        onclick: (el as any).onclick ? 'has-handler' : 'no-handler'
      })).filter((btn: any) => btn.text && btn.text.length > 0);
    });

    for (const button of buttons) {
      const key = `button-${button.text}`;
      
      // Skip sign out buttons to prevent page state issues
      if (button.text.toLowerCase().includes('sign out') || 
          button.text.toLowerCase().includes('logout') ||
          button.text.toLowerCase().includes('log out')) {
        this.emitEvent({ type: 'discovery_phase', phase: 'action_buttons', message: `Skipping button: ${button.text}` });
        continue;
      }
      
      if (!this.discoveredPages.has(key)) {
        this.discoveredPages.set(key, {
          url: this.page!.url(),
          title: button.text,
          type: 'action',
          selector: `text=${button.text}`, // Use text-based selector to avoid CSS escaping issues
          description: `Action button: ${button.text}`,
          accessible: true,
          status: 'pending',
        });
      }
    }
  }

  private async discoverForms(): Promise<void> {
    if (!this.page) return;

    this.emitEvent({ type: 'discovery_phase', phase: 'forms', message: 'Discovering forms...' });

    const forms = await this.page.$$eval('form', (formElements) => {
      // @ts-ignore - Running in browser context
      return formElements.map((form) => ({
        // @ts-ignore - Running in browser context
        action: (form as HTMLFormElement).action || window.location.href,
        // @ts-ignore - Running in browser context
        method: (form as HTMLFormElement).method || 'GET',
        selector: form.tagName.toLowerCase() + (form.id ? `#${form.id}` : '') + 
                  (form.className ? `.${form.className.split(' ').map((c: string) => c.replace(/([.:\/\[\]()])/g, '\\$1')).join('.')}` : ''),
        fields: Array.from(form.querySelectorAll('input, select, textarea')).map(f => ({
          type: (f as any).type,
          name: (f as any).name,
          id: (f as any).id
        }))
      }));
    });

    for (const form of forms) {
      const key = `form-${form.action}`;
      
      if (!this.discoveredPages.has(key)) {
        this.discoveredPages.set(key, {
          url: form.action,
          title: `Form: ${form.method} ${form.action}`,
          type: 'form',
          selector: form.selector,
          description: `Form with ${form.fields.length} fields`,
          accessible: true,
          status: 'pending',
        });
      }
    }
  }

  private async discoverAPIEndpoints(): Promise<void> {
    if (!this.page) return;

    this.emitEvent({ type: 'discovery_phase', phase: 'api_endpoints', message: 'Discovering API endpoints...' });

    // Listen to network requests to discover API calls
    const apiEndpoints: string[] = [];
    
    this.page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('/api/') || url.includes('/graphql')) {
        if (!apiEndpoints.includes(url)) {
          apiEndpoints.push(url);
          
          const key = `api-${url}`;
          if (!this.discoveredPages.has(key)) {
            this.discoveredPages.set(key, {
              url: url,
              title: `API: ${response.request().method()} ${url}`,
              type: 'api',
              description: `API endpoint: ${response.status()}`,
              accessible: response.ok(),
              status: 'pending',
            });
          }
        }
      }
    });

    // Wait a bit to capture API calls
    await this.page.waitForTimeout(2000);
  }

  async visitPage(pageKey: string): Promise<DiscoveredPage> {
    if (!this.page) throw new Error('Page not initialized');

    const pageData = this.discoveredPages.get(pageKey);
    if (!pageData) {
      throw new Error(`Page not found: ${pageKey}`);
    }

    this.emitEvent({ type: 'page_visit_start', page: pageData, message: `Visiting: ${pageData.title}` });
    
    try {
      const startTime = Date.now();

      if (pageData.type === 'navigation') {
        await this.page.goto(pageData.url, { waitUntil: 'domcontentloaded' });
        await this.page.waitForLoadState('networkidle', { timeout: 15000 });
      } else if (pageData.type === 'action' && pageData.selector) {
        // Use text-based selector for action buttons
        await this.page.click(pageData.selector);
        await this.page.waitForLoadState('networkidle', { timeout: 10000 });
      } else if (pageData.type === 'form' && pageData.selector) {
        // Just navigate to form page
        await this.page.goto(pageData.url, { waitUntil: 'domcontentloaded' });
        await this.page.waitForLoadState('networkidle', { timeout: 15000 });
      }

      const loadTime = Date.now() - startTime;
      pageData.loadTime = loadTime;
      pageData.status = 'completed';
      pageData.accessible = true;

      // Capture screenshot
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `page-${pageKey.replace(/[^a-zA-Z0-9]/g, '-')}-${timestamp}.png`;
      const filepath = path.join(this.screenshotsDir, filename);
      await this.page.screenshot({ path: filepath, fullPage: true });
      pageData.screenshotPath = filepath;

      // Run AI analysis on the page
      this.emitEvent({ type: 'ai_analysis_start', page: pageData, message: `Running AI analysis on ${pageData.title}...` });
      try {
        const analysis = await this.aiAnalyzer.analyzePage(this.page, pageData.url);
        pageData.aiAnalysis = analysis;
        this.emitEvent({ 
          type: 'ai_analysis_complete', 
          page: pageData, 
          analysis,
          message: `AI analysis complete for ${pageData.title}` 
        });
      } catch (error) {
        console.error('AI analysis failed:', error);
        this.emitEvent({ type: 'ai_analysis_failed', page: pageData, error: String(error) });
      }

      this.emitEvent({ 
        type: 'page_visit_complete', 
        page: pageData, 
        message: `Completed: ${pageData.title} (${loadTime}ms)` 
      });

      return pageData;
    } catch (error) {
      pageData.status = 'failed';
      pageData.accessible = false;
      pageData.error = error instanceof Error ? error.message : String(error);
      
      this.emitEvent({ 
        type: 'page_visit_failed', 
        page: pageData, 
        error: pageData.error 
      });

      return pageData;
    }
  }

  async visitAllPages(): Promise<DiscoveredPage[]> {
    const pages = Array.from(this.discoveredPages.values());
    const results: DiscoveredPage[] = [];

    for (const page of pages) {
      const pageKey = this.getPageKey(page);
      const result = await this.visitPage(pageKey);
      results.push(result);
    }

    return results;
  }

  private getPageKey(page: DiscoveredPage): string {
    if (page.type === 'navigation') {
      const url = new URL(page.url);
      return url.pathname + url.search;
    } else if (page.type === 'action') {
      return `button-${page.title}`;
    } else if (page.type === 'form') {
      return `form-${page.url}`;
    } else {
      return `api-${page.url}`;
    }
  }

  getDiscoveredPages(): DiscoveredPage[] {
    return Array.from(this.discoveredPages.values());
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
    }
    if (this.browser) {
      await this.browser.close();
    }
    this.page = null;
    this.context = null;
    this.browser = null;
  }
}
