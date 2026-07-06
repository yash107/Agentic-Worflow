import { EvidenceBundler, EvidenceBundle } from '../src/evidence/bundler';
import { JourneyResult } from '../src/journeys/runner';
import { DetectionResult } from '../src/detectors/detectors';

async function testBundler() {
  const bundler = new EvidenceBundler('https://example.com');

  const journeyResult: JourneyResult = {
    journeyName: 'test-journey',
    status: 'failure',
    duration_ms: 5000,
    steps: [
      {
        stepName: 'navigate',
        status: 'success',
        duration_ms: 1000,
        consoleLogs: [{ type: 'error', text: 'Test error', timestamp: Date.now() }],
        networkEvents: [{ url: 'https://example.com', method: 'GET', status: 200, statusText: 'OK', timing: 100, failed: false }],
      },
      {
        stepName: 'click',
        status: 'failure',
        duration_ms: 4000,
        error: 'Element not found',
        consoleLogs: [],
        networkEvents: [],
      },
    ],
    screenshotPath: './screenshots/test.png',
    ttfb_ms: 200,
    domContentLoaded_ms: 800,
    load_ms: 1500,
  };

  const detections: DetectionResult[] = [
    {
      detector: 'stall',
      triggered: true,
      severity: 'P2',
      message: 'Stall detected',
      evidence: { duration_ms: 4000 },
    },
  ];

  console.log('Testing createBundle...');
  const bundle = bundler.createBundle(journeyResult, 1, detections, 'abc123');
  console.log(`✓ Bundle created for journey: ${bundle.journey}, step: ${bundle.step}`);
  console.log(`  Deploy SHA: ${bundle.deploySha}`);
  console.log(`  Detections: ${bundle.detections.length}`);

  console.log('\nTesting createBundleForJourney...');
  const bundle2 = bundler.createBundleForJourney(journeyResult, detections);
  console.log(`✓ Bundle created: ${bundle2.journey}`);

  console.log('\nTesting addDiffWithPreviousRun...');
  const previousRun: JourneyResult = {
    ...journeyResult,
    status: 'success',
    duration_ms: 3000,
    steps: [
      {
        stepName: 'navigate',
        status: 'success',
        duration_ms: 1000,
        consoleLogs: [],
        networkEvents: [],
      },
    ],
  };

  const bundleWithDiff = bundler.addDiffWithPreviousRun(bundle, previousRun);
  console.log(`✓ Diff added: status changed = ${bundleWithDiff.diff?.statusChanged}`);
  console.log(`  Duration diff: ${bundleWithDiff.diff?.timingDiff.duration_ms}ms`);

  console.log('\nTesting bundleToJson...');
  const json = bundler.bundleToJson(bundle);
  console.log(`✓ JSON output length: ${json.length} chars`);

  console.log('\n✅ All bundler tests passed!');
}

testBundler();
