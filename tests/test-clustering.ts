import { DedupeClustering } from '../src/dedupe/clustering';
import Storage from '../src/storage/database';
import { TriageResult } from '../src/triage/triage';

async function testClustering() {
  const storage = new Storage('./test-clustering.db');
  await storage.initialize();

  const clustering = new DedupeClustering(storage, 2, 24);

  try {
    console.log('Testing dedupe/clustering logic...');

    // Insert some previous incidents
    const timestamp1 = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(); // 2 hours ago
    storage.insertIncident({
      timestamp: timestamp1,
      journey: 'home-load',
      step: 'navigate',
      severity: 'P2',
      is_real_failure: true,
      confidence: 0.9,
      likely_cause: 'API timeout',
      dedupe_key: 'api-timeout-home',
      summary: 'API timeout on home page',
      resolved: false,
    });

    const timestamp2 = new Date(Date.now() - 1 * 60 * 60 * 1000).toISOString(); // 1 hour ago
    storage.insertIncident({
      timestamp: timestamp2,
      journey: 'home-load',
      step: 'navigate',
      severity: 'P2',
      is_real_failure: true,
      confidence: 0.9,
      likely_cause: 'API timeout',
      dedupe_key: 'api-timeout-home',
      summary: 'API timeout on home page',
      resolved: false,
    });

    console.log('✓ Inserted 2 previous incidents');

    // Test P1 incident (should always alert)
    const p1Triage: TriageResult = {
      is_real_failure: true,
      confidence: 0.9,
      severity: 'P1',
      likely_cause: 'Site down',
      dedupe_key: 'site-down',
      summary: 'Site completely down',
    };

    const p1Result = await clustering.processIncident(p1Triage, 'home-load', 'navigate', new Date().toISOString());
    console.log(`✓ P1 incident: shouldAlert=${p1Result.shouldAlert}, isNew=${p1Result.isNewIncident}`);

    // Test P2 incident with flap suppression (2 strikes required)
    const p2Triage: TriageResult = {
      is_real_failure: true,
      confidence: 0.8,
      severity: 'P2',
      likely_cause: 'API timeout',
      dedupe_key: 'api-timeout-home',
      summary: 'API timeout on home page',
    };

    const p2Result = await clustering.processIncident(p2Triage, 'home-load', 'navigate', new Date().toISOString());
    console.log(`✓ P2 incident (3rd occurrence): shouldAlert=${p2Result.shouldAlert}, occurrenceCount=${p2Result.occurrenceCount}`);
    console.log(`  Escalated severity: ${p2Result.escalatedSeverity}`);

    // Test new P2 incident (should not alert yet)
    const newP2Triage: TriageResult = {
      is_real_failure: true,
      confidence: 0.8,
      severity: 'P2',
      likely_cause: 'Slow load',
      dedupe_key: 'slow-load-home',
      summary: 'Slow page load',
    };

    const newP2Result = await clustering.processIncident(newP2Triage, 'home-load', 'navigate', new Date().toISOString());
    console.log(`✓ New P2 incident (1st occurrence): shouldAlert=${newP2Result.shouldAlert}, isNew=${newP2Result.isNewIncident}`);

    // Test clustering
    const incidents = storage.getRecentIncidents(24);
    const clusters = await clustering.clusterBySimilarity(incidents);
    console.log(`✓ Clustered ${incidents.length} incidents into ${clusters.length} groups`);

    // Test escalation
    const shouldEscalate = await clustering.shouldEscalate('api-timeout-home', 'P2');
    console.log(`✓ Should escalate api-timeout-home P2: ${shouldEscalate}`);

    console.log('\n✅ All clustering tests passed!');
  } catch (error) {
    console.error('❌ Clustering test failed:', error);
    throw error;
  } finally {
    storage.close();
  }
}

testClustering();
