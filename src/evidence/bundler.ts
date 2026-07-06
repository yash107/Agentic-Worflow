import { JourneyResult } from '../journeys/runner';
import { DetectionResult } from '../detectors/detectors';

export interface EvidenceBundle {
  journey: string;
  step: string;
  url: string;
  timestamp: string;
  screenshot: string;
  consoleLogs: any[];
  networkEvents: any[];
  timing: {
    duration_ms: number;
    ttfb_ms?: number;
    domContentLoaded_ms?: number;
    load_ms?: number;
  };
  detections: DetectionResult[];
  error?: string;
  deploySha?: string;
  diff?: any;
}

export class EvidenceBundler {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  createBundle(
    journeyResult: JourneyResult,
    failedStepIndex: number,
    detections: DetectionResult[],
    deploySha?: string
  ): EvidenceBundle {
    const failedStep = journeyResult.steps[failedStepIndex];

    return {
      journey: journeyResult.journeyName,
      step: failedStep.stepName,
      url: this.baseUrl,
      timestamp: new Date().toISOString(),
      screenshot: journeyResult.screenshotPath || '',
      consoleLogs: failedStep.consoleLogs,
      networkEvents: failedStep.networkEvents,
      timing: {
        duration_ms: failedStep.duration_ms,
        ttfb_ms: journeyResult.ttfb_ms,
        domContentLoaded_ms: journeyResult.domContentLoaded_ms,
        load_ms: journeyResult.load_ms,
      },
      detections,
      error: failedStep.error,
      deploySha,
    };
  }

  createBundleForJourney(
    journeyResult: JourneyResult,
    detections: DetectionResult[],
    deploySha?: string
  ): EvidenceBundle {
    // Use the first failed step or the last step if journey succeeded
    const failedStepIndex = journeyResult.steps.findIndex((s) => s.status === 'failure');
    const stepIndex = failedStepIndex >= 0 ? failedStepIndex : journeyResult.steps.length - 1;

    return this.createBundle(journeyResult, stepIndex, detections, deploySha);
  }

  addDiffWithPreviousRun(bundle: EvidenceBundle, previousRun?: JourneyResult): EvidenceBundle {
    if (!previousRun) {
      return bundle;
    }

    const hasDetections = bundle.detections.length > 0;
    const currentStatus = hasDetections ? 'failure' : 'success';

    const diff = {
      timingDiff: {
        duration_ms: bundle.timing.duration_ms - previousRun.duration_ms,
        ttfb_ms: bundle.timing.ttfb_ms && previousRun.ttfb_ms ? bundle.timing.ttfb_ms - previousRun.ttfb_ms : undefined,
        domContentLoaded_ms:
          bundle.timing.domContentLoaded_ms && previousRun.domContentLoaded_ms
            ? bundle.timing.domContentLoaded_ms - previousRun.domContentLoaded_ms
            : undefined,
        load_ms: bundle.timing.load_ms && previousRun.load_ms ? bundle.timing.load_ms - previousRun.load_ms : undefined,
      },
      statusChanged: previousRun.status !== currentStatus,
    };

    return { ...bundle, diff };
  }

  bundleToJson(bundle: EvidenceBundle): string {
    return JSON.stringify(bundle, null, 2);
  }
}
