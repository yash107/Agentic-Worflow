import { JourneyRunner } from '../src/journeys/runner';
import { MedJourneJourneys } from '../src/journeys/journeys';

async function testJourneys() {
  const runner = new JourneyRunner('https://example.com', './test-screenshots');
  const journeys = new MedJourneJourneys(runner);

  try {
    console.log('Initializing runner...');
    await runner.initialize();
    console.log('✓ Runner initialized');

    console.log('\nTesting home load journey...');
    const homeResult = await journeys.runHomeLoad();
    console.log(`✓ Home load: ${homeResult.status} (${homeResult.duration_ms}ms)`);

    console.log('\nTesting signup start journey...');
    const signupResult = await journeys.runSignupStart();
    console.log(`✓ Signup start: ${signupResult.status} (${signupResult.duration_ms}ms)`);

    console.log('\nTesting login screen journey...');
    const loginResult = await journeys.runLoginScreen();
    console.log(`✓ Login screen: ${loginResult.status} (${loginResult.duration_ms}ms)`);

    console.log('\n✅ Journey tests completed!');
    console.log('Note: Some journeys may fail against example.com as it lacks the expected selectors.');
    console.log('This is expected behavior - journeys are designed for medjourne.com.');
  } catch (error) {
    console.error('❌ Journey test failed:', error);
    throw error;
  } finally {
    await runner.close();
  }
}

testJourneys();
