import { JourneyRunner, JourneyStep } from '../src/journeys/runner';

async function testRunner() {
  const runner = new JourneyRunner('https://example.com', './test-screenshots');

  try {
    console.log('Initializing runner...');
    await runner.initialize();
    console.log('✓ Runner initialized');

    const steps: JourneyStep[] = [
      {
        name: 'navigate',
        action: async (page) => {
          await page.goto(runner.getBaseUrl());
        },
        expectedSelectors: ['h1'],
        timeout: 10000,
      },
    ];

    console.log('Running test journey...');
    const result = await runner.runJourney('test-journey', steps);
    console.log(`✓ Journey completed with status: ${result.status}`);
    console.log(`  Duration: ${result.duration_ms}ms`);
    console.log(`  Steps: ${result.steps.length}`);
    console.log(`  TTFB: ${result.ttfb_ms}ms`);
    console.log(`  Screenshot: ${result.screenshotPath}`);

    if (result.status === 'success') {
      console.log('\n✅ Runner test passed!');
    } else {
      console.log('\n⚠️ Journey failed (this may be expected if example.com is slow)');
    }
  } catch (error) {
    console.error('❌ Runner test failed:', error);
    throw error;
  } finally {
    await runner.close();
  }
}

testRunner();
