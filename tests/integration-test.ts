import dotenv from 'dotenv';
import Orchestrator from '../src/orchestrator';

// Set environment variables for testing
process.env.NVIDIA_API_KEY = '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';
process.env.NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
process.env.NVIDIA_MODEL = 'deepseek-ai/deepseek-v4-flash';
process.env.BASE_URL = 'https://example.com'; // Using example.com for demo
process.env.SLACK_WEBHOOK_URL = ''; // No real webhook for test
process.env.RATE_LIMIT_MINUTES = '0'; // Disable rate limit for test
process.env.BLANK_PAGE_TEXT_THRESHOLD = '50';
process.env.STALL_TIMEOUT_SECONDS = '10';
process.env.SLOW_LOAD_THRESHOLD_MS = '8000';

async function runIntegrationTest() {
  console.log('=== Starting Integration Test ===\n');
  console.log('Target: https://example.com (demo site)');
  console.log('Note: Using example.com instead of medjourne.com for demonstration\n');

  const orchestrator = new Orchestrator();

  try {
    await orchestrator.initialize();
    console.log('✓ Orchestrator initialized');

    await orchestrator.runAllJourneys();
    console.log('\n✅ Integration test completed successfully');
  } catch (error) {
    console.error('\n❌ Integration test failed:', error);
    throw error;
  } finally {
    await orchestrator.cleanup();
  }
}

runIntegrationTest();
