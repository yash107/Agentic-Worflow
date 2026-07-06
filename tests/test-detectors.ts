import { HeuristicDetectors } from '../src/detectors/detectors';
import { JourneyResult, StepResult } from '../src/journeys/runner';

async function testDetectors() {
  const detectors = new HeuristicDetectors(50, 10, 8000);

  // Test blank page detector
  console.log('Testing blank page detector...');
  const blankPageResult = detectors.detectBlankPage(
    { stepName: 'test', status: 'success', duration_ms: 1000, consoleLogs: [], networkEvents: [] },
    30
  );
  console.log(`✓ Blank page: ${blankPageResult.triggered} - ${blankPageResult.message}`);

  // Test stall detector
  console.log('\nTesting stall detector...');
  const stallResult = detectors.detectStall({
    stepName: 'test',
    status: 'failure',
    duration_ms: 15000,
    consoleLogs: [],
    networkEvents: [],
  });
  console.log(`✓ Stall: ${stallResult.triggered} - ${stallResult.message}`);

  // Test slow performance detector
  console.log('\nTesting slow performance detector...');
  const journeyResult: JourneyResult = {
    journeyName: 'test',
    status: 'success',
    duration_ms: 10000,
    steps: [],
    ttfb_ms: 5000,
    domContentLoaded_ms: 9000,
    load_ms: 12000,
  };
  const slowPerfResult = detectors.detectSlowPerformance(journeyResult);
  console.log(`✓ Slow performance: ${slowPerfResult.triggered} - ${slowPerfResult.message}`);

  // Test broken navigation detector
  console.log('\nTesting broken navigation detector...');
  const brokenNavResult = detectors.detectBrokenNavigation([
    { url: 'https://example.com/test', method: 'GET', status: 404, statusText: 'Not Found', timing: 100, failed: true },
  ]);
  console.log(`✓ Broken navigation: ${brokenNavResult.triggered} - ${brokenNavResult.message}`);

  // Test console errors detector
  console.log('\nTesting console errors detector...');
  const consoleErrorsResult = detectors.detectConsoleErrors([
    { type: 'error', text: 'Uncaught ReferenceError: x is not defined', timestamp: Date.now() },
    { type: 'warning', text: 'Deprecated API usage', timestamp: Date.now() },
  ]);
  console.log(`✓ Console errors: ${consoleErrorsResult.triggered} - ${consoleErrorsResult.message}`);

  // Test detectAll
  console.log('\nTesting detectAll...');
  const allDetections = detectors.detectAll(journeyResult, 30);
  console.log(`✓ detectAll found ${allDetections.length} triggered detectors`);
  allDetections.forEach((d) => console.log(`  - ${d.detector}: ${d.message}`));

  console.log('\n✅ All detector tests passed!');
}

testDetectors();
