import { Page } from '@playwright/test';

export interface PageAnalysis {
  url: string;
  consoleErrors: ConsoleError[];
  networkIssues: NetworkIssue[];
  performanceMetrics: PerformanceMetrics;
  layoutIssues: LayoutIssue[];
  accessibilityIssues: AccessibilityIssue[];
  aiAnalysis?: AIAnalysis;
}

export interface ConsoleError {
  message: string;
  source: string;
  timestamp: number;
  severity: 'error' | 'warning' | 'info';
}

export interface NetworkIssue {
  url: string;
  status: number;
  method: string;
  timing: number;
  failed: boolean;
  severity: 'critical' | 'warning' | 'info';
}

export interface PerformanceMetrics {
  loadTime: number;
  ttfb: number;
  domContentLoaded: number;
  resourceCount: number;
  slowResources: string[];
  firstContentfulPaint: number;
  largestContentfulPaint: number;
  firstInputDelay: number;
  cumulativeLayoutShift: number;
  timeToInteractive: number;
  totalBlockingTime: number;
  apiResponseTimes: { url: string; time: number; status: number }[];
  resourceSizeAnalysis: { totalSize: number; largeResources: string[] };
}

export interface LayoutIssue {
  type: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  element?: string;
}

export interface AccessibilityIssue {
  type: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  element?: string;
}

export interface AIAnalysis {
  summary: string;
  severity: 'P1' | 'P2' | 'P3';
  issues: AIIssue[];
  recommendations: string[];
  confidence: number;
}

export interface AIIssue {
  category: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  affectedElements: string[];
}

export class AIAnalyzer {
  private ollamaBaseUrl: string;
  private ollamaModel: string;

  constructor() {
    this.ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    this.ollamaModel = process.env.OLLAMA_MODEL || 'llama3.2';
  }

  async analyzePage(page: Page, url: string): Promise<PageAnalysis> {
    const analysis: PageAnalysis = {
      url,
      consoleErrors: [],
      networkIssues: [],
      performanceMetrics: {
        loadTime: 0,
        ttfb: 0,
        domContentLoaded: 0,
        resourceCount: 0,
        slowResources: [],
        firstContentfulPaint: 0,
        largestContentfulPaint: 0,
        firstInputDelay: 0,
        cumulativeLayoutShift: 0,
        timeToInteractive: 0,
        totalBlockingTime: 0,
        apiResponseTimes: [],
        resourceSizeAnalysis: { totalSize: 0, largeResources: [] },
      },
      layoutIssues: [],
      accessibilityIssues: [],
    };

    // Capture console errors
    analysis.consoleErrors = await this.captureConsoleErrors(page);

    // Capture network issues
    analysis.networkIssues = await this.captureNetworkIssues(page);

    // Capture performance metrics
    analysis.performanceMetrics = await this.capturePerformanceMetrics(page);

    // Capture layout issues
    analysis.layoutIssues = await this.captureLayoutIssues(page);

    // Capture accessibility issues
    analysis.accessibilityIssues = await this.captureAccessibilityIssues(page);

    // Run AI analysis
    analysis.aiAnalysis = await this.runAIAnalysis(analysis);

    return analysis;
  }

  private async captureConsoleErrors(page: Page): Promise<ConsoleError[]> {
    const errors: ConsoleError[] = [];

    page.on('console', (msg) => {
      const type = msg.type();
      if (type === 'error' || type === 'warning') {
        errors.push({
          message: msg.text(),
          source: msg.location()?.url || 'unknown',
          timestamp: Date.now(),
          severity: type === 'error' ? 'error' : 'warning',
        });
      }
    });

    // Wait a bit to capture any console messages
    await page.waitForTimeout(1000);

    return errors;
  }

  private async captureNetworkIssues(page: Page): Promise<NetworkIssue[]> {
    const issues: NetworkIssue[] = [];

    page.on('response', async (response) => {
      const status = response.status();
      const timing = response.request().timing();

      if (status >= 400) {
        issues.push({
          url: response.url(),
          status,
          method: response.request().method(),
          timing: timing.responseEnd || 0,
          failed: true,
          severity: status >= 500 ? 'critical' : 'warning',
        });
      }

      // Check for slow responses (>2s)
      if (timing.responseEnd && timing.responseEnd > 2000) {
        issues.push({
          url: response.url(),
          status,
          method: response.request().method(),
          timing: timing.responseEnd,
          failed: false,
          severity: 'warning',
        });
      }
    });

    // Wait for network activity
    await page.waitForTimeout(2000);

    return issues;
  }

  private async capturePerformanceMetrics(page: Page): Promise<PerformanceMetrics> {
    const metrics = await page.evaluate(() => {
      const entries = performance.getEntries() as any[];
      const navigation = entries.find((e: any) => e.entryType === 'navigation');
      const resources = entries.filter((e: any) => e.entryType === 'resource');

      // Calculate resource sizes
      let totalSize = 0;
      const largeResources: string[] = [];
      resources.forEach((r: any) => {
        if (r.transferSize) {
          totalSize += r.transferSize;
          if (r.transferSize > 500000) { // > 500KB
            largeResources.push(r.name);
          }
        }
      });

      // Track API response times
      const apiResponseTimes: { url: string; time: number; status: number }[] = [];
      resources.forEach((r: any) => {
        if (r.name.includes('/api/') || r.name.includes('/graphql')) {
          apiResponseTimes.push({
            url: r.name,
            time: r.duration || 0,
            status: 200 // Default since we don't have status in performance entries
          });
        }
      });

      return {
        loadTime: navigation ? navigation.loadEventEnd - navigation.fetchStart : 0,
        ttfb: navigation ? navigation.responseStart - navigation.requestStart : 0,
        domContentLoaded: navigation ? navigation.domContentLoadedEventEnd - navigation.fetchStart : 0,
        resourceCount: resources.length,
        slowResources: resources
          .filter((r: any) => r.duration > 2000)
          .map((r: any) => r.name),
        firstContentfulPaint: 0, // Will be captured separately
        largestContentfulPaint: 0, // Will be captured separately
        firstInputDelay: 0, // Will be captured separately
        cumulativeLayoutShift: 0, // Will be captured separately
        timeToInteractive: navigation ? navigation.domInteractive - navigation.fetchStart : 0,
        totalBlockingTime: 0, // Will be calculated
        apiResponseTimes,
        resourceSizeAnalysis: { totalSize, largeResources },
      };
    });

    // Capture Web Vitals if available
    try {
      const webVitals = await page.evaluate(() => {
        // Try to get FCP from Paint entries
        // @ts-ignore - Performance API types
        const paintEntries = performance.getEntriesByType('paint');
        // @ts-ignore - Performance API types
        const fcp = paintEntries.find((e: any) => e.name === 'first-contentful-paint');
        
        return {
          firstContentfulPaint: fcp ? fcp.startTime : 0,
        };
      });
      
      metrics.firstContentfulPaint = webVitals.firstContentfulPaint;
    } catch (e) {
      // Web Vitals not available
    }

    return metrics;
  }

  private async captureLayoutIssues(page: Page): Promise<LayoutIssue[]> {
    const issues = await page.evaluate(() => {
      // @ts-ignore - Running in browser context
      const layoutIssues: any[] = [];

      // Check for elements with negative z-index that might be hidden
      // @ts-ignore - Running in browser context
      const negativeZIndex = Array.from(document.querySelectorAll('*')).filter((el: any) => {
        // @ts-ignore - Running in browser context
        const style = window.getComputedStyle(el);
        const zIndex = parseInt(style.zIndex);
        return zIndex < 0 && style.position !== 'static';
      });

      if (negativeZIndex.length > 0) {
        layoutIssues.push({
          type: 'negative_zindex',
          description: `${negativeZIndex.length} elements with negative z-index detected`,
          severity: 'warning',
        });
      }

      // Check for overflow issues
      // @ts-ignore - Running in browser context
      const overflowElements = Array.from(document.querySelectorAll('*')).filter((el: any) => {
        // @ts-ignore - Running in browser context
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return (
          (style.overflow === 'auto' || style.overflow === 'scroll') &&
          el.scrollHeight > el.clientHeight &&
          rect.height < 100
        );
      });

      if (overflowElements.length > 0) {
        layoutIssues.push({
          type: 'overflow_issue',
          description: `${overflowElements.length} small containers with overflow detected`,
          severity: 'warning',
        });
      }

      // Check for text overflow
      // @ts-ignore - Running in browser context
      const textOverflow = Array.from(document.querySelectorAll('*')).filter((el: any) => {
        // @ts-ignore - Running in browser context
        const style = window.getComputedStyle(el);
        return style.textOverflow === 'ellipsis' && style.whiteSpace === 'nowrap';
      });

      if (textOverflow.length > 10) {
        layoutIssues.push({
          type: 'text_overflow',
          description: `${textOverflow.length} elements with text overflow ellipsis`,
          severity: 'info',
        });
      }

      // Check for overlapping elements (like sidebar overlapping content)
      // @ts-ignore - Running in browser context
      const allElements = Array.from(document.querySelectorAll('*')).filter((el: any) => {
        // @ts-ignore - Running in browser context
        const style = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return rect.width > 50 && rect.height > 50 && style.position !== 'static';
      });

      let overlapCount = 0;
      const overlappingElements: string[] = [];

      for (let i = 0; i < allElements.length; i++) {
        for (let j = i + 1; j < allElements.length; j++) {
          // @ts-ignore - Running in browser context
          const el1 = allElements[i];
          // @ts-ignore - Running in browser context
          const el2 = allElements[j];
          // @ts-ignore - Running in browser context
          const rect1 = el1.getBoundingClientRect();
          // @ts-ignore - Running in browser context
          const rect2 = el2.getBoundingClientRect();
          // @ts-ignore - Running in browser context
          const style1 = window.getComputedStyle(el1);
          // @ts-ignore - Running in browser context
          const style2 = window.getComputedStyle(el2);
          // @ts-ignore - Running in browser context
          const zIndex1 = parseInt(style1.zIndex) || 0;
          // @ts-ignore - Running in browser context
          const zIndex2 = parseInt(style2.zIndex) || 0;

          // Check if rectangles overlap significantly
          const overlapX = Math.max(0, Math.min(rect1.right, rect2.right) - Math.max(rect1.left, rect2.left));
          const overlapY = Math.max(0, Math.min(rect1.bottom, rect2.bottom) - Math.max(rect1.top, rect2.top));
          const overlapArea = overlapX * overlapY;
          const minArea = Math.min(rect1.width * rect1.height, rect2.width * rect2.height);

          if (overlapArea > minArea * 0.3 && zIndex1 !== zIndex2) {
            overlapCount++;
            if (overlapCount <= 5) {
              // @ts-ignore - Running in browser context
              overlappingElements.push(el1.tagName + (el1.className ? `.${el1.className.split(' ')[0]}` : ''));
            }
          }
        }
      }

      if (overlapCount > 0) {
        layoutIssues.push({
          type: 'overlapping_elements',
          description: `${overlapCount} potentially overlapping elements detected (z-index conflicts). This may cause UI elements like sidebars to overlap content.`,
          severity: 'warning',
          element: overlappingElements.slice(0, 3).join(', '),
        });
      }

      return layoutIssues;
    });

    return issues;
  }

  private async captureAccessibilityIssues(page: Page): Promise<AccessibilityIssue[]> {
    const issues = await page.evaluate(() => {
      // @ts-ignore - Running in browser context
      const a11yIssues: any[] = [];

      // Check for images without alt text
      // @ts-ignore - Running in browser context
      const imagesWithoutAlt = Array.from(document.querySelectorAll('img')).filter((img: any) => !img.alt);
      if (imagesWithoutAlt.length > 0) {
        a11yIssues.push({
          type: 'missing_alt_text',
          description: `${imagesWithoutAlt.length} images missing alt text`,
          severity: 'warning',
        });
      }

      // Check for links without meaningful text
      // @ts-ignore - Running in browser context
      const linksWithoutText = Array.from(document.querySelectorAll('a')).filter((a: any) => {
        const text = a.textContent?.trim();
        return !text || text.length === 0;
      });
      if (linksWithoutText.length > 0) {
        a11yIssues.push({
          type: 'empty_links',
          description: `${linksWithoutText.length} links without meaningful text`,
          severity: 'warning',
        });
      }

      // Check for form inputs without labels
      // @ts-ignore - Running in browser context
      const inputsWithoutLabels = Array.from(document.querySelectorAll('input')).filter((input: any) => {
        // @ts-ignore - Running in browser context
        const hasLabel = document.querySelector(`label[for="${input.id}"]`);
        const hasAriaLabel = input.getAttribute('aria-label');
        const hasPlaceholder = input.getAttribute('placeholder');
        return !hasLabel && !hasAriaLabel && !hasPlaceholder;
      });
      if (inputsWithoutLabels.length > 0) {
        a11yIssues.push({
          type: 'unlabeled_inputs',
          description: `${inputsWithoutLabels.length} form inputs without labels`,
          severity: 'warning',
        });
      }

      // Check for missing lang attribute
      // @ts-ignore - Running in browser context
      if (!document.documentElement.lang) {
        a11yIssues.push({
          type: 'missing_lang',
          description: 'HTML element missing lang attribute',
          severity: 'critical',
        });
      }

      return a11yIssues;
    });

    return issues;
  }

  private async runAIAnalysis(analysis: PageAnalysis): Promise<AIAnalysis> {
    try {
      const prompt = this.buildAnalysisPrompt(analysis);

      const response = await fetch(`${this.ollamaBaseUrl}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.ollamaModel,
          prompt,
          format: 'json',
          stream: false,
        }),
      });

      const data = await response.json() as { response: string };
      const aiResult = JSON.parse(data.response);

      return {
        summary: aiResult.summary || 'No summary provided',
        severity: aiResult.severity || 'P3',
        issues: aiResult.issues || [],
        recommendations: aiResult.recommendations || [],
        confidence: aiResult.confidence || 0.5,
      };
    } catch (error) {
      console.error('AI analysis failed:', error);
      return {
        summary: 'AI analysis failed',
        severity: 'P3',
        issues: [],
        recommendations: [],
        confidence: 0,
      };
    }
  }

  private buildAnalysisPrompt(analysis: PageAnalysis): string {
    const criticalErrors = analysis.consoleErrors.filter(e => e.severity === 'error');
    const criticalNetwork = analysis.networkIssues.filter(n => n.severity === 'critical');
    const criticalLayout = analysis.layoutIssues.filter(l => l.severity === 'critical');
    const criticalA11y = analysis.accessibilityIssues.filter(a => a.severity === 'critical');

    let prompt = `Analyze this web page and identify issues:\n\n`;
    prompt += `URL: ${analysis.url}\n\n`;

    if (criticalErrors.length > 0) {
      prompt += `Console Errors (${criticalErrors.length}):\n`;
      criticalErrors.forEach(e => {
        prompt += `- ${e.message} (from ${e.source})\n`;
      });
      prompt += '\n';
    }

    if (criticalNetwork.length > 0) {
      prompt += `Network Issues (${criticalNetwork.length}):\n`;
      criticalNetwork.forEach(n => {
        prompt += `- ${n.method} ${n.url} returned ${n.status}\n`;
      });
      prompt += '\n';
    }

    if (analysis.performanceMetrics.loadTime > 3000) {
      prompt += `Performance: Page load time is ${analysis.performanceMetrics.loadTime}ms (slow)\n\n`;
    }

    if (criticalLayout.length > 0) {
      prompt += `Layout Issues (${criticalLayout.length}):\n`;
      criticalLayout.forEach(l => {
        prompt += `- ${l.description}\n`;
      });
      prompt += '\n';
    }

    if (criticalA11y.length > 0) {
      prompt += `Accessibility Issues (${criticalA11y.length}):\n`;
      criticalA11y.forEach(a => {
        prompt += `- ${a.description}\n`;
      });
      prompt += '\n';
    }

    prompt += `Provide a JSON response with this structure:
{
  "summary": "Brief summary of the page health",
  "severity": "P1" or "P2" or "P3" (based on overall severity),
  "issues": [
    {
      "category": "console|network|performance|layout|accessibility",
      "description": "Description of the issue",
      "severity": "critical|warning|info",
      "affectedElements": ["list of affected elements"]
    }
  ],
  "recommendations": ["list of actionable recommendations"],
  "confidence": 0.0-1.0
}`;

    return prompt;
  }
}
