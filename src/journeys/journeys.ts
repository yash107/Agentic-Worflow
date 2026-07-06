import { JourneyRunner, JourneyStep } from './runner';

export class MedJourneJourneys {
  private runner: JourneyRunner;

  constructor(runner: JourneyRunner) {
    this.runner = runner;
  }

  async homeLoad(): Promise<JourneyStep[]> {
    const baseUrl = this.runner.getBaseUrl();
    return [
      {
        name: 'navigate-home',
        action: async (page) => {
          await page.goto(`${baseUrl}`, { waitUntil: 'domcontentloaded' });
        },
        expectedSelectors: ['body'],
        timeout: 15000,
      },
    ];
  }

  async signupStart(): Promise<JourneyStep[]> {
    const baseUrl = this.runner.getBaseUrl();
    return [
      {
        name: 'navigate-signup',
        action: async (page) => {
          await page.goto(`${baseUrl}/signup`, { waitUntil: 'domcontentloaded' });
        },
        expectedSelectors: ['form', 'input[type="email"]', 'input[type="password"]'],
        timeout: 15000,
      },
    ];
  }

  async loginScreen(): Promise<JourneyStep[]> {
    const baseUrl = this.runner.getBaseUrl();
    return [
      {
        name: 'navigate-login',
        action: async (page) => {
          await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
        },
        expectedSelectors: ['form', 'input[type="email"]', 'input[type="password"]'],
        timeout: 15000,
      },
    ];
  }

  async authenticatedFlow(email: string, password: string): Promise<JourneyStep[]> {
    const baseUrl = this.runner.getBaseUrl();
    return [
      {
        name: 'navigate-login',
        action: async (page) => {
          await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded' });
        },
        expectedSelectors: ['form'],
        timeout: 15000,
      },
      {
        name: 'fill-credentials',
        action: async (page) => {
          await page.fill('input[type="email"]', email);
          await page.fill('input[type="password"]', password);
        },
        timeout: 5000,
      },
      {
        name: 'submit-login',
        action: async (page) => {
          await page.click('button[type="submit"], input[type="submit"]');
          await page.waitForLoadState('networkidle', { timeout: 15000 });
        },
        expectedSelectors: ['body'], // Will verify page loaded after login
        timeout: 15000,
      },
      {
        name: 'verify-authenticated',
        action: async (page) => {
          // Navigate to dashboard or verify auth state
          const currentUrl = page.url();
          if (currentUrl.includes('/login')) {
            throw new Error('Login failed - still on login page');
          }
        },
        timeout: 5000,
      },
    ];
  }

  async runHomeLoad() {
    const steps = await this.homeLoad();
    return this.runner.runJourney('home-load', steps);
  }

  async runSignupStart() {
    const steps = await this.signupStart();
    return this.runner.runJourney('signup-start', steps);
  }

  async runLoginScreen() {
    const steps = await this.loginScreen();
    return this.runner.runJourney('login-screen', steps);
  }

  async runAuthenticatedFlow(email: string, password: string) {
    const steps = await this.authenticatedFlow(email, password);
    return this.runner.runJourney('authenticated-flow', steps);
  }
}
