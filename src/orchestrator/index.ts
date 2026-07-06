import dotenv from 'dotenv';
import { JourneyRunner } from '../journeys/runner';
import { MedJourneJourneys } from '../journeys/journeys';
import { HeuristicDetectors } from '../detectors/detectors';
import { EvidenceBundler } from '../evidence/bundler';
import { AITriage } from '../triage/triage';
import { DedupeClustering } from '../dedupe/clustering';
import Storage from '../storage/database';

dotenv.config();

export class Orchestrator {
  private storage: Storage;
  private journeyRunner: JourneyRunner;
  private journeys: MedJourneJourneys;
  private detectors: HeuristicDetectors;
  private bundler: EvidenceBundler;
  private triage: AITriage;
  private dedupe: DedupeClustering;
  private rateLimitMinutes: number;

  constructor() {
    const baseUrl = process.env.BASE_URL || 'https://medjourne.com';
    const screenshotsDir = process.env.SCREENSHOTS_DIR || './screenshots';
    const dbPath = process.env.DB_PATH || './monitoring.db';
    const aiProvider = process.env.AI_PROVIDER || 'rule-based';
    const ollamaBaseUrl = process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    const ollamaModel = process.env.OLLAMA_MODEL || 'llama3.2';
    const nvidiaApiKey = process.env.NVIDIA_API_KEY || '';
    const nvidiaBaseUrl = process.env.NVIDIA_BASE_URL || 'https://integrate.api.nvidia.com/v1';
    const nvidiaModel = process.env.NVIDIA_MODEL || 'deepseek-ai/deepseek-v4-flash';
    const rateLimitMinutes = parseInt(process.env.RATE_LIMIT_MINUTES || '5', 10);

    const blankPageThreshold = parseInt(process.env.BLANK_PAGE_TEXT_THRESHOLD || '50', 10);
    const stallTimeout = parseInt(process.env.STALL_TIMEOUT_SECONDS || '10', 10);
    const slowLoadThreshold = parseInt(process.env.SLOW_LOAD_THRESHOLD_MS || '8000', 10);

    this.storage = new Storage(dbPath);
    this.journeyRunner = new JourneyRunner(baseUrl, screenshotsDir);
    this.journeys = new MedJourneJourneys(this.journeyRunner);
    this.detectors = new HeuristicDetectors(blankPageThreshold, stallTimeout, slowLoadThreshold);
    this.bundler = new EvidenceBundler(baseUrl);
    this.triage = new AITriage(aiProvider, { ollamaBaseUrl, ollamaModel, nvidiaApiKey, nvidiaBaseUrl, nvidiaModel });
    this.dedupe = new DedupeClustering(this.storage);
    this.rateLimitMinutes = rateLimitMinutes;
  }

  async initialize(): Promise<void> {
    await this.storage.initialize();
    await this.journeyRunner.initialize();
  }

  async checkRateLimit(): Promise<boolean> {
    const recentRuns = this.storage.getRecentRuns(1);
    if (recentRuns.length === 0) {
      return true; // No recent runs, allow
    }

    const lastRun = recentRuns[0];
    const lastRunTime = new Date(lastRun.timestamp).getTime();
    const currentTime = Date.now();
    const elapsedMinutes = (currentTime - lastRunTime) / (1000 * 60);

    return elapsedMinutes >= this.rateLimitMinutes;
  }

  async runJourney(journeyName: string, runFn: () => any): Promise<void> {
    console.log(`\n=== Running journey: ${journeyName} ===`);

    try {
      const result = await runFn();

      // Store run in database
      this.storage.insertRun({
        timestamp: new Date().toISOString(),
        journey: journeyName,
        status: result.status,
        duration_ms: result.duration_ms,
        screenshot_path: result.screenshotPath,
        ttfb_ms: result.ttfb_ms,
        dom_content_loaded_ms: result.domContentLoaded_ms,
        load_ms: result.load_ms,
      });

      console.log(`Journey ${journeyName} completed: ${result.status} (${result.duration_ms}ms)`);

      // If journey failed, run detectors and triage
      if (result.status === 'failure' || result.steps.some((s: any) => s.status === 'failure')) {
        await this.handleFailure(result, journeyName);
      }
    } catch (error) {
      console.error(`Journey ${journeyName} failed with error:`, error);
      throw error;
    }
  }

  private async handleFailure(result: any, journeyName: string): Promise<void> {
    console.log(`Handling failure for ${journeyName}...`);

    // Get body text length for blank page detection (simplified - would need actual page access)
    const bodyTextLength = 1000; // Placeholder - in real implementation, get from page

    // Run detectors
    const detections = this.detectors.detectAll(result, bodyTextLength);
    console.log(`Detected ${detections.length} issues`);

    if (detections.length === 0) {
      console.log('No detections triggered, skipping triage');
      return;
    }

    // Create evidence bundle
    const evidenceBundle = this.bundler.createBundleForJourney(result, detections);
    console.log('Evidence bundle created');

    // Run AI triage
    const triageResult = await this.triage.triage(evidenceBundle);
    console.log(`AI triage: is_real_failure=${triageResult.is_real_failure}, severity=${triageResult.severity}`);

    // Only process if AI confirms it's a real failure
    if (!triageResult.is_real_failure) {
      console.log('AI classified as noise/flake, skipping alert');
      return;
    }

    // Run dedupe/clustering
    const dedupeResult = await this.dedupe.processIncident(
      triageResult,
      journeyName,
      evidenceBundle.step,
      evidenceBundle.timestamp
    );
    console.log(`Dedupe: shouldAlert=${dedupeResult.shouldAlert}, occurrenceCount=${dedupeResult.occurrenceCount}`);

    // Store incident in database
    this.storage.insertIncident({
      timestamp: evidenceBundle.timestamp,
      journey: journeyName,
      step: evidenceBundle.step,
      severity: dedupeResult.escalatedSeverity || triageResult.severity,
      is_real_failure: triageResult.is_real_failure,
      confidence: triageResult.confidence,
      likely_cause: triageResult.likely_cause,
      dedupe_key: triageResult.dedupe_key,
      summary: triageResult.summary,
      screenshot_path: evidenceBundle.screenshot,
      resolved: false,
    });

    console.log(`Incident stored: ${triageResult.summary} (shouldAlert: ${dedupeResult.shouldAlert})`);
  }

  async runAllJourneys(): Promise<void> {
    console.log('=== Starting Synthetic Monitoring Run ===');

    // Check rate limit
    const canRun = await this.checkRateLimit();
    if (!canRun) {
      console.log(`Rate limit: Cannot run yet. Minimum ${this.rateLimitMinutes} minutes between runs.`);
      return;
    }

    try {
      // Run all journeys
      await this.runJourney('home-load', () => this.journeys.runHomeLoad());
      await this.runJourney('signup-start', () => this.journeys.runSignupStart());
      await this.runJourney('login-screen', () => this.journeys.runLoginScreen());

      // Authenticated flow requires credentials
      const testEmail = process.env.TEST_EMAIL;
      const testPassword = process.env.TEST_PASSWORD;
      if (testEmail && testPassword) {
        await this.runJourney('authenticated-flow', () =>
          this.journeys.runAuthenticatedFlow(testEmail, testPassword)
        );
      } else {
        console.log('Skipping authenticated flow: TEST_EMAIL and TEST_PASSWORD not set');
      }

      console.log('\n=== All journeys completed ===');
    } catch (error) {
      console.error('Error running journeys:', error);
      throw error;
    }
  }

  async cleanup(): Promise<void> {
    await this.journeyRunner.close();
    this.storage.close();
  }
}

async function main() {
  const orchestrator = new Orchestrator();

  try {
    await orchestrator.initialize();
    await orchestrator.runAllJourneys();
  } catch (error) {
    console.error('Orchestrator error:', error);
    process.exit(1);
  } finally {
    await orchestrator.cleanup();
  }
}

if (require.main === module) {
  main();
}

export default Orchestrator;
