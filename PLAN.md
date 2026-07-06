# Implementation Plan for AI-Powered Synthetic Monitoring Agent

## Dependency-Ordered Build Checklist

1. **Initialize Node.js/TypeScript project**
   - Create package.json with dependencies (playwright, openai, better-sqlite3, etc.)
   - Configure tsconfig.json
   - Set up ESLint and Prettier configs

2. **Create environment configuration**
   - Create .env.example with all required env vars
   - Document NVIDIA_API_KEY, SLACK_WEBHOOK_URL, BASE_URL, TEST_CREDENTIALS

3. **Implement storage layer (SQLite)**
   - Create database schema (runs table, incidents table)
   - Implement storage interface (insert run, insert incident, query recent incidents)
   - Add migration script for table creation

4. **Implement journey runner core**
   - Create base journey runner class with Playwright setup
   - Implement step execution with timeout handling
   - Add console log capture
   - Add network request/response capture
   - Add screenshot capture per step
   - Add timing marks (TTFB, domContentLoaded, load)

5. **Implement specific journeys**
   - Home load journey (navigate to /, wait for network idle)
   - Signup start journey (navigate to signup, check form presence)
   - Login screen journey (navigate to login, check form presence)
   - Authenticated flow journey (login with test creds, navigate to dashboard)

6. **Implement heuristic detectors**
   - Blank page detector (body text length < threshold, no key selectors)
   - Stall detector (no DOM mutation/XHR after action within N seconds)
   - Slow performance detector (TTFB/LCP/load > threshold)
   - Broken navigation detector (404 status, redirect loops, expired link)
   - Console error detector (capture JS errors, failed asset loads)

7. **Implement evidence bundler**
   - Create evidence bundle structure (journey, step, url, screenshot, console, network, timing)
   - Add diff vs previous run comparison
   - Add deploy SHA correlation if available

8. **Implement AI triage module**
   - Create triage.ts with OpenAI client abstraction
   - Implement NVIDIA NIM integration
   - Design triage system prompt for structured JSON output
   - Add response parsing (is_real_failure, confidence, severity, likely_cause, dedupe_key, summary)

9. **Implement dedupe/clustering logic**
   - Store last 24h of incident summaries
   - Implement cosine similarity or context-based deduping
   - Add flap suppression (require 2 consecutive confirms for non-P1)

10. **Implement Slack alerting**
    - Create Slack webhook client
    - Format rich blocks (severity, screenshot, cause, link)
    - Add rate limiting to prevent spam

11. **Implement main orchestrator**
    - Create runner that executes all journeys
    - Wire detectors → evidence bundler → AI triage → dedupe → alerting
    - Add 5-minute rate limit enforcement
    - Add error handling and logging

12. **Create static dashboard**
    - Build single HTML page with embedded JS
    - Read SQLite/JSON export
    - Render run timeline
    - Render open/closed incidents
    - Add basic styling

13. **Create GitHub Actions workflow**
    - Set up cron schedule (every 5-10 minutes)
    - Configure Node.js runner
    - Add secrets setup (NVIDIA_API_KEY, SLACK_WEBHOOK_URL, TEST_CREDENTIALS)
    - Add artifact upload for SQLite DB and screenshots
    - Add workflow dispatch for manual runs

14. **Create test fixtures and mock data**
    - Mock journey responses for unit tests
    - Create sample incident data for dashboard testing
    - Add unit tests for detectors
    - Add unit tests for triage module

15. **Write comprehensive README**
    - Architecture diagram (ASCII)
    - Failure classes covered vs not covered
    - AI triage prompt structure explanation
    - False-positive strategy
    - Setup instructions
    - Environment variables documentation

16. **Create deliverables folder structure**
    - Set up /deliverables directory
    - Add placeholder for evidence bundles
    - Add placeholder for alert logs
    - Add placeholder for dashboard screenshot

17. **Final integration testing**
    - Run full pipeline against medjourne.com (respecting rate limit)
    - Verify all journeys execute
    - Verify detectors trigger correctly
    - Verify AI triage produces valid output
    - Verify Slack alerts fire (if incidents found)
    - Verify dashboard renders correctly

18. **Write FINDINGS.md**
    - Document any real issues found during live run
    - Document noise-filtering effectiveness
    - Summarize performance observations
