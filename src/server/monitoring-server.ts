import express from 'express';
import cors from 'cors';
import { Orchestrator } from '../orchestrator';
import { PageDiscovery } from '../page-discovery/page-discovery';

const app = express();
const PORT = process.env.MONITORING_PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.static('src/dashboard'));
app.use('/screenshots', express.static('screenshots'));

// Store for real-time events
const eventClients: Set<express.Response> = new Set();

// SSE endpoint for real-time updates
app.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  eventClients.add(res);

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: 'connected', message: 'Connected to monitoring stream' })}\n\n`);

  req.on('close', () => {
    eventClients.delete(res);
  });
});

// Helper to broadcast events to all clients
function broadcastEvent(event: any) {
  const data = `data: ${JSON.stringify(event)}\n\n`;
  eventClients.forEach(client => {
    try {
      client.write(data);
    } catch (error) {
      eventClients.delete(client);
    }
  });
}

// Endpoint to trigger monitoring run
app.post('/run-monitoring', async (req, res) => {
  try {
    broadcastEvent({ type: 'status', message: 'Starting monitoring run...' });
    
    const orchestrator = new Orchestrator();
    await orchestrator.initialize();

    // Override the orchestrator methods to broadcast events
    const originalRunJourney = orchestrator['runJourney'].bind(orchestrator);
    
    orchestrator['runJourney'] = async (journeyName: string, runFn: () => any) => {
      broadcastEvent({ type: 'journey_start', journey: journeyName, timestamp: new Date().toISOString() });
      
      try {
        const result = await runFn();
        
        // Send screenshot if available
        if (result.screenshotPath) {
          broadcastEvent({ 
            type: 'screenshot_captured', 
            journey: journeyName,
            screenshot_path: result.screenshotPath,
            timestamp: new Date().toISOString()
          });
        }
        
        // Send step information
        if (result.steps && result.steps.length > 0) {
          broadcastEvent({ 
            type: 'steps_update', 
            journey: journeyName,
            steps: result.steps,
            timestamp: new Date().toISOString()
          });
        }
        
        broadcastEvent({ 
          type: 'journey_complete', 
          journey: journeyName, 
          status: result.status,
          duration: result.duration_ms,
          screenshot_path: result.screenshotPath,
          timestamp: new Date().toISOString()
        });

        // Store run in database
        orchestrator['storage'].insertRun({
          timestamp: new Date().toISOString(),
          journey: journeyName,
          status: result.status,
          duration_ms: result.duration_ms,
          screenshot_path: result.screenshotPath,
          ttfb_ms: result.ttfb_ms,
          dom_content_loaded_ms: result.domContentLoaded_ms,
          load_ms: result.load_ms,
        });

        // If journey failed, run detectors and triage
        if (result.status === 'failure' || result.steps.some((s: any) => s.status === 'failure')) {
          broadcastEvent({ type: 'analysis_start', journey: journeyName, message: 'Running failure analysis...' });
          
          const bodyTextLength = 1000; // Placeholder
          const detections = orchestrator['detectors'].detectAll(result, bodyTextLength);
          
          broadcastEvent({ 
            type: 'detections', 
            journey: journeyName, 
            count: detections.length,
            detections: detections.slice(0, 5) // Send first 5 detections
          });

          if (detections.length > 0) {
            const evidenceBundle = orchestrator['bundler'].createBundleForJourney(result, detections);
            broadcastEvent({ type: 'ai_triage_start', journey: journeyName, message: 'Running AI analysis with Ollama...' });
            
            const triageResult = await orchestrator['triage'].triage(evidenceBundle);
            
            broadcastEvent({ 
              type: 'ai_triage_complete', 
              journey: journeyName,
              triage: triageResult,
              timestamp: new Date().toISOString()
            });

            if (triageResult.is_real_failure) {
              const dedupeResult = await orchestrator['dedupe'].processIncident(
                triageResult,
                journeyName,
                evidenceBundle.step,
                evidenceBundle.timestamp
              );

              orchestrator['storage'].insertIncident({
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

              broadcastEvent({ 
                type: 'incident_created', 
                journey: journeyName,
                incident: {
                  severity: dedupeResult.escalatedSeverity || triageResult.severity,
                  summary: triageResult.summary,
                  likely_cause: triageResult.likely_cause,
                  confidence: triageResult.confidence,
                  screenshot_path: evidenceBundle.screenshot
                }
              });
            }
          }
        }

        return result;
      } catch (error) {
        broadcastEvent({ type: 'journey_error', journey: journeyName, error: String(error) });
        throw error;
      }
    };

    // Override runAllJourneys to broadcast events
    orchestrator['runAllJourneys'] = async () => {
      broadcastEvent({ type: 'run_start', message: 'Starting all journeys...' });
      
      try {
        await orchestrator['runJourney']('home-load', () => orchestrator['journeys'].runHomeLoad());
        await orchestrator['runJourney']('signup-start', () => orchestrator['journeys'].runSignupStart());
        await orchestrator['runJourney']('login-screen', () => orchestrator['journeys'].runLoginScreen());

        const testEmail = process.env.TEST_EMAIL;
        const testPassword = process.env.TEST_PASSWORD;
        if (testEmail && testPassword) {
          await orchestrator['runJourney']('authenticated-flow', () =>
            orchestrator['journeys'].runAuthenticatedFlow(testEmail, testPassword)
          );
        } else {
          broadcastEvent({ type: 'info', message: 'Skipping authenticated flow: credentials not set' });
        }

        broadcastEvent({ type: 'run_complete', message: 'All journeys completed' });
      } catch (error) {
        broadcastEvent({ type: 'run_error', error: String(error) });
        throw error;
      }
    };

    await orchestrator.runAllJourneys();
    await orchestrator.cleanup();

    res.json({ success: true, message: 'Monitoring run completed' });
  } catch (error) {
    console.error('Monitoring run error:', error);
    broadcastEvent({ type: 'error', error: String(error) });
    res.status(500).json({ success: false, error: String(error) });
  }
});

// Endpoint to get current status
app.get('/status', (req, res) => {
  res.json({
    connectedClients: eventClients.size,
    status: 'running'
  });
});

// Endpoint to trigger page discovery and monitoring
app.post('/run-page-discovery', async (req, res) => {
  console.log('POST /run-page-discovery received');
  try {
    const baseUrl = process.env.BASE_URL || 'https://medjourne.com';
    const screenshotsDir = process.env.SCREENSHOTS_DIR || './screenshots';
    const testEmail = process.env.TEST_EMAIL;
    const testPassword = process.env.TEST_PASSWORD;

    console.log('Credentials check:', { testEmail: !!testEmail, testPassword: !!testPassword });

    if (!testEmail || !testPassword) {
      console.log('Credentials missing');
      broadcastEvent({ type: 'error', error: 'Credentials not set in environment' });
      return res.status(400).json({ success: false, error: 'Credentials not set' });
    }

    console.log('Starting page discovery...');
    broadcastEvent({ type: 'status', message: 'Starting page discovery...' });

    const discovery = new PageDiscovery(baseUrl, screenshotsDir);
    
    // Set up event callback for real-time updates
    discovery.setEventCallback((event) => {
      broadcastEvent(event);
    });

    await discovery.initialize();

    // Login first
    broadcastEvent({ type: 'login_attempt', message: 'Attempting login...' });
    const loginSuccess = await discovery.login(testEmail, testPassword);

    if (!loginSuccess) {
      broadcastEvent({ type: 'error', error: 'Login failed' });
      await discovery.close();
      return res.status(400).json({ success: false, error: 'Login failed' });
    }

    // Discover all pages
    const discoveredPages = await discovery.discoverPages();
    
    broadcastEvent({ 
      type: 'pages_discovered', 
      count: discoveredPages.length,
      pages: discoveredPages 
    });

    // Visit all pages
    broadcastEvent({ type: 'page_visits_start', message: 'Starting to visit all discovered pages...' });
    const visitResults = await discovery.visitAllPages();

    broadcastEvent({ 
      type: 'page_visits_complete', 
      total: visitResults.length,
      successful: visitResults.filter(p => p.status === 'completed').length,
      failed: visitResults.filter(p => p.status === 'failed').length
    });

    await discovery.close();

    res.json({ 
      success: true, 
      discoveredPages: discoveredPages.length,
      visitResults 
    });
  } catch (error) {
    console.error('Page discovery error:', error);
    broadcastEvent({ type: 'error', error: String(error) });
    res.status(500).json({ success: false, error: String(error) });
  }
});

app.listen(PORT, () => {
  console.log(`\n🚀 Real-time Monitoring Server running on http://localhost:${PORT}`);
  console.log(`📊 Dashboard: http://localhost:${PORT}/index.html`);
  console.log(`🔄 SSE Stream: http://localhost:${PORT}/events\n`);
});

export default app;
