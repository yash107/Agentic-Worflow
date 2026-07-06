import Storage from '../src/storage/database';

async function testStorage() {
  const storage = new Storage('./test-monitoring.db');
  
  try {
    console.log('Initializing storage...');
    await storage.initialize();
    console.log('✓ Storage initialized');

    console.log('Inserting test run...');
    const runId = storage.insertRun({
      timestamp: new Date().toISOString(),
      journey: 'test-journey',
      status: 'success',
      duration_ms: 1500,
      screenshot_path: './screenshots/test.png',
      ttfb_ms: 200,
      dom_content_loaded_ms: 800,
      load_ms: 1500,
    });
    console.log(`✓ Run inserted with ID: ${runId}`);

    console.log('Inserting test incident...');
    const incidentId = storage.insertIncident({
      timestamp: new Date().toISOString(),
      journey: 'test-journey',
      step: 'navigate',
      severity: 'P2',
      is_real_failure: true,
      confidence: 0.9,
      likely_cause: 'Network timeout',
      dedupe_key: 'network-timeout-home',
      summary: 'Home page failed to load within timeout',
      screenshot_path: './screenshots/test-incident.png',
      resolved: false,
    });
    console.log(`✓ Incident inserted with ID: ${incidentId}`);

    console.log('Querying recent runs...');
    const runs = storage.getRecentRuns(10);
    console.log(`✓ Found ${runs.length} runs`);

    console.log('Querying recent incidents...');
    const incidents = storage.getRecentIncidents(24);
    console.log(`✓ Found ${incidents.length} incidents`);

    console.log('Querying open incidents...');
    const openIncidents = storage.getOpenIncidents();
    console.log(`✓ Found ${openIncidents.length} open incidents`);

    console.log('Exporting to JSON...');
    const jsonExport = storage.exportToJson();
    console.log(`✓ Exported ${jsonExport.runs.length} runs and ${jsonExport.incidents.length} incidents`);

    console.log('\n✅ All storage tests passed!');
  } catch (error) {
    console.error('❌ Storage test failed:', error);
    throw error;
  } finally {
    storage.close();
  }
}

testStorage();
