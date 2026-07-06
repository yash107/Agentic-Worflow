import { AITriage } from '../src/triage/triage';
import { EvidenceBundle } from '../src/evidence/bundler';

async function testTriage() {
  const apiKey = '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';
  const triage = new AITriage(apiKey);

  const evidenceBundle: EvidenceBundle = {
    journey: 'home-load',
    step: 'navigate-home',
    url: 'https://medjourne.com',
    timestamp: new Date().toISOString(),
    screenshot: './screenshots/test.png',
    consoleLogs: [
      { type: 'error', text: 'Uncaught TypeError: Cannot read property of undefined', timestamp: Date.now() },
    ],
    networkEvents: [
      { url: 'https://medjourne.com/api/data', method: 'GET', status: 500, statusText: 'Internal Server Error', timing: 2000, failed: true },
    ],
    timing: {
      duration_ms: 5000,
      ttfb_ms: 1000,
      domContentLoaded_ms: 3000,
      load_ms: 5000,
    },
    detections: [
      {
        detector: 'broken-navigation',
        triggered: true,
        severity: 'P1',
        message: 'Broken navigation detected: 1 critical failures',
        evidence: { criticalFailures: [{ url: 'https://medjourne.com/api/data', status: 500 }] },
      },
      {
        detector: 'console-errors',
        triggered: true,
        severity: 'P2',
        message: 'Console errors detected: 1 errors',
        evidence: { errorCount: 1 },
      },
    ],
    error: 'Failed to load critical API endpoint',
    deploySha: 'abc123',
  };

  try {
    console.log('Testing AI triage with NVIDIA NIM...');
    const result = await triage.triage(evidenceBundle);
    console.log('✓ AI triage completed');
    console.log(`  Real failure: ${result.is_real_failure}`);
    console.log(`  Confidence: ${result.confidence}`);
    console.log(`  Severity: ${result.severity}`);
    console.log(`  Likely cause: ${result.likely_cause}`);
    console.log(`  Dedupe key: ${result.dedupe_key}`);
    console.log(`  Summary: ${result.summary}`);
    if (result.reasoning) {
      console.log(`  Reasoning: ${result.reasoning}`);
    }

    console.log('\n✅ AI triage test passed!');
  } catch (error) {
    console.error('❌ AI triage test failed:', error);
    throw error;
  }
}

testTriage();
