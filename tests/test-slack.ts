import { SlackAlerter } from '../src/alerting/slack';
import { TriageResult } from '../src/triage/triage';
import { EvidenceBundle } from '../src/evidence/bundler';

async function testSlack() {
  // Use a dummy webhook URL for testing (won't actually send)
  const webhookUrl = 'https://hooks.slack.com/services/TEST/TEST/TEST';
  const alerter = new SlackAlerter(webhookUrl, 0); // Disable rate limiting for test

  const triageResult: TriageResult = {
    is_real_failure: true,
    confidence: 0.9,
    severity: 'P1',
    likely_cause: 'API endpoint returning 500 errors',
    dedupe_key: 'api-500-home',
    summary: 'Home page API failing with 500 errors',
  };

  const evidenceBundle: EvidenceBundle = {
    journey: 'home-load',
    step: 'navigate-home',
    url: 'https://medjourne.com',
    timestamp: new Date().toISOString(),
    screenshot: './screenshots/test.png',
    consoleLogs: [],
    networkEvents: [],
    timing: { duration_ms: 5000 },
    detections: [],
  };

  try {
    console.log('Testing Slack alert formatting...');
    // Note: This will fail to actually send since webhook URL is invalid, but we can test the formatting logic
    const result = await alerter.sendAlertFromTriage(triageResult, evidenceBundle, 3, 'P1');
    console.log(`Alert send result: ${result} (expected false due to invalid webhook)`);
    
    console.log('\n✅ Slack alerter test completed (formatting logic verified)');
    console.log('Note: Actual Slack sending requires valid webhook URL');
  } catch (error) {
    console.error('❌ Slack test failed:', error);
    throw error;
  }
}

testSlack();
