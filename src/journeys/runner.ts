import { chromium, Browser, Page, BrowserContext } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

export interface JourneyStep {
  name: string;
  action: (page: Page) => Promise<void>;
  expectedSelectors?: string[];
  timeout?: number;
}

export interface JourneyResult {
  journeyName: string;
  status: 'success' | 'failure';
  duration_ms: number;
  steps: StepResult[];
  screenshotPath?: string;
  ttfb_ms?: number;
  domContentLoaded_ms?: number;
  load_ms?: number;
}

export interface StepResult {
  stepName: string;
  status: 'success' | 'failure';
  duration_ms: number;
  error?: string;
  consoleLogs: ConsoleMessage[];
  networkEvents: NetworkEvent[];
}

export interface ConsoleMessage {
  type: string;
  text: string;
  timestamp: number;
}

export interface NetworkEvent {
  url: string;
  method: string;
  status: number;
  statusText: string;
  timing: number;
  failed: boolean;
}

export class JourneyRunner {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private screenshotsDir: string;
  private baseUrl: string;

  constructor(baseUrl: string, screenshotsDir: string = './screenshots') {
    this.baseUrl = baseUrl;
    this.screenshotsDir = screenshotsDir;
    this.ensureScreenshotsDir();
  }

  private ensureScreenshotsDir(): void {
    if (!fs.existsSync(this.screenshotsDir)) {
      fs.mkdirSync(this.screenshotsDir, { recursive: true });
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

  private async captureConsoleLogs(): Promise<ConsoleMessage[]> {
    const logs: ConsoleMessage[] = [];

    if (!this.page) return logs;

    this.page.on('console', (msg) => {
      logs.push({
        type: msg.type(),
        text: msg.text(),
        timestamp: Date.now(),
      });
    });

    return logs;
  }

  private async captureNetworkEvents(): Promise<NetworkEvent[]> {
    const events: NetworkEvent[] = [];

    if (!this.page) return events;

    this.page.on('response', async (response) => {
      const timing = response.request().timing();
      events.push({
        url: response.url(),
        method: response.request().method(),
        status: response.status(),
        statusText: response.statusText(),
        timing: timing.responseEnd || 0,
        failed: response.ok() === false,
      });
    });

    return events;
  }

  private async captureTimingMarks(): Promise<{
    ttfb_ms?: number;
    domContentLoaded_ms?: number;
    load_ms?: number;
  }> {
    if (!this.page) return {};

    const timing = await this.page.evaluate(() => {
      const entries = performance.getEntries() as any[];
      const navEntry = entries.find((e) => e.entryType === 'navigation');
      if (!navEntry) return {};

      return {
        ttfb_ms: navEntry.responseStart - navEntry.requestStart,
        domContentLoaded_ms: navEntry.domContentLoadedEventEnd - navEntry.fetchStart,
        load_ms: navEntry.loadEventEnd - navEntry.fetchStart,
      };
    });

    return timing;
  }

  private async takeScreenshot(journeyName: string, stepName: string): Promise<string> {
    if (!this.page) throw new Error('Page not initialized');

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `${journeyName}-${stepName}-${timestamp}.png`;
    const filepath = path.join(this.screenshotsDir, filename);

    await this.page.screenshot({ path: filepath, fullPage: true });
    return filepath;
  }

  async runJourney(journeyName: string, steps: JourneyStep[]): Promise<JourneyResult> {
    if (!this.page) throw new Error('Page not initialized');

    const startTime = Date.now();
    const stepResults: StepResult[] = [];
    let journeyStatus: 'success' | 'failure' = 'success';
    let journeyScreenshot: string | undefined;

    for (const step of steps) {
      const stepStartTime = Date.now();
      const consoleLogs = await this.captureConsoleLogs();
      const networkEvents = await this.captureNetworkEvents();

      try {
        await step.action(this.page);

        // Wait for expected selectors if provided
        if (step.expectedSelectors && step.expectedSelectors.length > 0) {
          await Promise.all(
            step.expectedSelectors.map((selector) =>
              this.page!.waitForSelector(selector, { timeout: step.timeout || 5000 })
            )
          );
        }

        // Wait for network idle to ensure page is stable
        await this.page.waitForLoadState('networkidle', { timeout: step.timeout || 10000 });

        const stepDuration = Date.now() - stepStartTime;

        stepResults.push({
          stepName: step.name,
          status: 'success',
          duration_ms: stepDuration,
          consoleLogs,
          networkEvents,
        });

        // Take screenshot after each step
        const screenshotPath = await this.takeScreenshot(journeyName, step.name);
        if (!journeyScreenshot) {
          journeyScreenshot = screenshotPath; // Keep first step screenshot as journey screenshot
        }
      } catch (error) {
        const stepDuration = Date.now() - stepStartTime;
        journeyStatus = 'failure';

        stepResults.push({
          stepName: step.name,
          status: 'failure',
          duration_ms: stepDuration,
          error: error instanceof Error ? error.message : String(error),
          consoleLogs,
          networkEvents,
        });

        // Take screenshot on failure
        journeyScreenshot = await this.takeScreenshot(journeyName, `${step.name}-failure`);
        break; // Stop journey on first failure
      }
    }

    const totalDuration = Date.now() - startTime;
    const timingMarks = await this.captureTimingMarks();

    return {
      journeyName,
      status: journeyStatus,
      duration_ms: totalDuration,
      steps: stepResults,
      screenshotPath: journeyScreenshot,
      ttfb_ms: timingMarks.ttfb_ms,
      domContentLoaded_ms: timingMarks.domContentLoaded_ms,
      load_ms: timingMarks.load_ms,
    };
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

  getPage(): Page {
    if (!this.page) throw new Error('Page not initialized');
    return this.page;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }
}
