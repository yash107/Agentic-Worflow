import { JourneyResult, StepResult, ConsoleMessage, NetworkEvent } from '../journeys/runner';

export interface DetectionResult {
  detector: string;
  triggered: boolean;
  severity: 'P1' | 'P2' | 'P3';
  message: string;
  evidence?: any;
}

export class HeuristicDetectors {
  private blankPageTextThreshold: number;
  private stallTimeoutSeconds: number;
  private slowLoadThresholdMs: number;

  constructor(
    blankPageTextThreshold: number = 50,
    stallTimeoutSeconds: number = 10,
    slowLoadThresholdMs: number = 8000
  ) {
    this.blankPageTextThreshold = blankPageTextThreshold;
    this.stallTimeoutSeconds = stallTimeoutSeconds;
    this.slowLoadThresholdMs = slowLoadThresholdMs;
  }

  detectBlankPage(stepResult: StepResult, bodyTextLength: number): DetectionResult {
    const triggered = bodyTextLength < this.blankPageTextThreshold;

    return {
      detector: 'blank-page',
      triggered,
      severity: 'P1',
      message: triggered
        ? `Blank page detected: body text length (${bodyTextLength}) below threshold (${this.blankPageTextThreshold})`
        : 'Blank page not detected',
      evidence: { bodyTextLength, threshold: this.blankPageTextThreshold },
    };
  }

  detectStall(stepResult: StepResult): DetectionResult {
    const triggered = stepResult.duration_ms > this.stallTimeoutSeconds * 1000;

    return {
      detector: 'stall',
      triggered,
      severity: 'P2',
      message: triggered
        ? `Stall detected: step took ${stepResult.duration_ms}ms, exceeding ${this.stallTimeoutSeconds}s threshold`
        : 'No stall detected',
      evidence: { duration_ms: stepResult.duration_ms, threshold_ms: this.stallTimeoutSeconds * 1000 },
    };
  }

  detectSlowPerformance(journeyResult: JourneyResult): DetectionResult {
    const issues: string[] = [];

    if (journeyResult.ttfb_ms && journeyResult.ttfb_ms > this.slowLoadThresholdMs) {
      issues.push(`TTFB: ${journeyResult.ttfb_ms}ms`);
    }

    if (journeyResult.domContentLoaded_ms && journeyResult.domContentLoaded_ms > this.slowLoadThresholdMs) {
      issues.push(`DOM Content Loaded: ${journeyResult.domContentLoaded_ms}ms`);
    }

    if (journeyResult.load_ms && journeyResult.load_ms > this.slowLoadThresholdMs) {
      issues.push(`Load: ${journeyResult.load_ms}ms`);
    }

    const triggered = issues.length > 0;

    return {
      detector: 'slow-performance',
      triggered,
      severity: 'P2',
      message: triggered
        ? `Slow performance detected: ${issues.join(', ')}`
        : 'Performance within acceptable limits',
      evidence: {
        ttfb_ms: journeyResult.ttfb_ms,
        domContentLoaded_ms: journeyResult.domContentLoaded_ms,
        load_ms: journeyResult.load_ms,
        threshold_ms: this.slowLoadThresholdMs,
      },
    };
  }

  detectBrokenNavigation(networkEvents: NetworkEvent[]): DetectionResult {
    const failedRequests = networkEvents.filter((e) => e.failed || e.status >= 400);
    const criticalFailures = failedRequests.filter((e) => e.status === 404 || e.status === 500 || e.status === 503);

    const triggered = criticalFailures.length > 0;

    return {
      detector: 'broken-navigation',
      triggered,
      severity: 'P1',
      message: triggered
        ? `Broken navigation detected: ${criticalFailures.length} critical failures (${criticalFailures.map((f) => `${f.status} ${f.url}`).join(', ')})`
        : 'No broken navigation detected',
      evidence: {
        totalFailed: failedRequests.length,
        criticalFailures: criticalFailures.map((f) => ({ url: f.url, status: f.status })),
      },
    };
  }

  detectConsoleErrors(consoleLogs: ConsoleMessage[]): DetectionResult {
    const errors = consoleLogs.filter((log) => log.type === 'error');
    const warnings = consoleLogs.filter((log) => log.type === 'warning');

    const triggered = errors.length > 0;

    return {
      detector: 'console-errors',
      triggered,
      severity: errors.length > 5 ? 'P1' : 'P2',
      message: triggered
        ? `Console errors detected: ${errors.length} errors, ${warnings.length} warnings`
        : 'No console errors detected',
      evidence: {
        errorCount: errors.length,
        warningCount: warnings.length,
        errors: errors.slice(0, 5).map((e) => e.text), // Limit to first 5 errors
      },
    };
  }

  detectAll(journeyResult: JourneyResult, bodyTextLength: number = 1000): DetectionResult[] {
    const results: DetectionResult[] = [];

    // Run detectors on each failed step
    for (const step of journeyResult.steps) {
      if (step.status === 'failure') {
        results.push(this.detectStall(step));
      }

      results.push(this.detectConsoleErrors(step.consoleLogs));
      results.push(this.detectBrokenNavigation(step.networkEvents));
    }

    // Run journey-level detectors
    results.push(this.detectBlankPage(journeyResult.steps[0], bodyTextLength));
    results.push(this.detectSlowPerformance(journeyResult));

    return results.filter((d) => d.triggered);
  }
}
