# AI-Powered Synthetic Monitoring Agent

An autonomous monitoring system for medjourne.com that combines Playwright-based synthetic journeys, heuristic detectors, and AI-powered triage to detect and classify incidents with minimal false positives.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  GitHub Actions (cron, every 10 min)                       │
│  - No server to maintain, free, naturally rate-limited       │
└───────────────────┬───────────────────────────────────────────┘
                     │ triggers
                     ▼
┌─────────────────────────────────────────────────────────────┐
│  Runner Job (Node/TS + Playwright)                          │
│                                                                │
│  1. JOURNEY RUNNER                                             │
│     - home load, signup start, login screen, authed flow      │
│     - captures: console logs, network, screenshots, timing     │
│                                                                │
│  2. HEURISTIC DETECTORS (pre-filter noise)                    │
│     - blank-page, stall, slow, broken nav, console errors      │
│                                                                │
│  3. EVIDENCE BUNDLE                                           │
│     { journey, step, url, screenshot, console[], network[],    │
│       timing, diff_vs_previous_run }                           │
└───────────────────┬───────────────────────────────────────────┘
                     │ only fires if heuristic tripped
                     ▼
┌─────────────────────────────────────────────────────────────┐
│  AI TRIAGE LAYER (NVIDIA NIM API, OpenAI-compatible)         │
│  - classify: real failure vs noise/flake                       │
│  - severity: P1/P2/P3 with reasoning                          │
│  - dedupe_key for grouping                                     │
│  - root-cause hypothesis in plain English                       │
└───────────────────┬───────────────────────────────────────────┘
                     │
        ┌────────────┴────────────┐
        ▼                         ▼
┌───────────────┐        ┌─────────────────────┐
│ Slack webhook  │        │ SQLite (monitoring.db)│
│ (rich blocks)  │        │  runs table          │
│                │        │  incidents table     │
└───────────────┘        └──────────┬──────────┘
                                   ▼
                          ┌─────────────────────┐
                          │ Static HTML Dashboard │
                          │ - run timeline       │
                          │ - open incidents     │
                          └─────────────────────┘
```

## Failure Classes Covered

### ✅ Covered (External Observer)

- **Blank pages**: Body text length below threshold, no key selectors present
- **Stalls**: No DOM mutation/XHR after action within timeout
- **Slow performance**: TTFB, domContentLoaded, or load time exceeding threshold
- **Broken navigation**: 404/500/503 status codes, redirect loops
- **Console errors**: JavaScript errors, failed asset loads
- **API failures**: Network request failures detected via Playwright

### ❌ Not Covered (Requires Internal Access)

- Server-side error logs (would need APM integration)
- Database query performance (would need DB metrics)
- Feature flag state (would need internal API)
- Deploy webhook correlation (would need deploy system integration)
- Real user metrics (would need RUM SDK)

## AI Triage Strategy

### System Prompt Design

The AI triage prompt is structured to force JSON output with specific fields:

```json
{
  "is_real_failure": boolean,
  "confidence": number (0-1),
  "severity": "P1" | "P2" | "P3",
  "likely_cause": string,
  "dedupe_key": string,
  "summary": string,
  "reasoning": string
}
```

**Severity Guidelines:**
- **P1**: Site completely down, critical functionality broken, security issues
- **P2**: Degraded performance, partial functionality broken, UI issues
- **P3**: Minor issues, cosmetic problems, non-critical errors

### False-Positive Strategy

Three-layer filtering to minimize noise:

1. **Heuristic Pre-filter**: Only send to AI if a detector triggers
2. **AI Confidence Threshold**: Low confidence (<0.7) incidents are logged but don't alert
3. **Flap Suppression**: P2/P3 require 2 consecutive strikes before alerting; P1 alerts immediately

### Provider Abstraction

The LLM client is abstracted behind `triage.ts`. To switch providers:

```typescript
// Change NVIDIA to OpenAI, Anthropic, etc.
const triage = new AITriage(apiKey, baseURL, model);
```

## Setup Instructions

### Prerequisites

- Node.js 18+
- npm or yarn

### Local Development

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Copy `.env.example` to `.env` and configure:
   ```bash
   cp .env.example .env
   ```

4. Set required environment variables:
   ```env
   NVIDIA_API_KEY=your_nvidia_api_key
   BASE_URL=https://medjourne.com
   TEST_EMAIL=test@example.com
   TEST_PASSWORD=your_test_password
   SLACK_WEBHOOK_URL=https://hooks.slack.com/services/YOUR/WEBHOOK/URL
   ```

5. Build and run:
   ```bash
   npm run build
   npm start
   ```

### GitHub Actions Setup

1. Fork this repository
2. Add secrets to your repository settings:
   - `NVIDIA_API_KEY`: Your NVIDIA NIM API key
   - `BASE_URL`: Target site URL (default: https://medjourne.com)
   - `TEST_EMAIL`: Test account email
   - `TEST_PASSWORD`: Test account password
   - `SLACK_WEBHOOK_URL`: Slack incoming webhook URL
   - Optional: `RATE_LIMIT_MINUTES`, detector thresholds

3. Enable GitHub Actions on your repository
4. The workflow will run every 10 minutes automatically
5. Use "Run workflow" button for manual runs

### Dashboard

1. Open `src/dashboard/index.html` in a browser
2. Click "Load Sample Data" to see demo
3. Or upload `monitoring-export.json` from GitHub Actions artifacts

## Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `NVIDIA_API_KEY` | Yes | - | NVIDIA NIM API key for AI triage |
| `NVIDIA_BASE_URL` | No | https://integrate.api.nvidia.com/v1 | NVIDIA API endpoint |
| `NVIDIA_MODEL` | No | deepseek-ai/deepseek-v4-flash | Model to use |
| `BASE_URL` | No | https://medjourne.com | Target site to monitor |
| `TEST_EMAIL` | No | - | Test account email for auth flow |
| `TEST_PASSWORD` | No | - | Test account password for auth flow |
| `SLACK_WEBHOOK_URL` | No | - | Slack incoming webhook URL |
| `RATE_LIMIT_MINUTES` | No | 5 | Minimum minutes between runs |
| `BLANK_PAGE_TEXT_THRESHOLD` | No | 50 | Body text length for blank page detection |
| `STALL_TIMEOUT_SECONDS` | No | 10 | Timeout for stall detection |
| `SLOW_LOAD_THRESHOLD_MS` | No | 8000 | Threshold for slow performance detection |

## Project Structure

```
synthetic-monitoring-agent/
├── src/
│   ├── journeys/          # Playwright journey definitions
│   ├── detectors/        # Heuristic detectors
│   ├── evidence/         # Evidence bundler
│   ├── triage/           # AI triage module
│   ├── dedupe/           # Dedupe/clustering logic
│   ├── alerting/         # Slack alerting
│   ├── storage/          # SQLite database layer
│   ├── orchestrator/     # Main orchestrator
│   └── dashboard/        # Static HTML dashboard
├── tests/                # Unit tests and fixtures
├── .github/workflows/    # GitHub Actions workflow
├── .env.example          # Environment variables template
└── package.json          # Dependencies and scripts
```

## Design Decisions

### Why GitHub Actions?

- No server to maintain
- Free compute with built-in rate limiting
- Built-in artifact storage for screenshots and database
- Easy manual triggering via workflow dispatch
- Reproducible runs in isolated environment

### Why Playwright over HTTP checks?

- Detects blank renders, stuck JS, silent stalls
- Captures console errors and network failures
- Provides screenshots for debugging
- Measures real user timing (TTFB, load, etc.)

### Why sql.js over better-sqlite3?

- Pure JavaScript, no native compilation needed
- Cross-platform compatibility (no Windows SDK issues)
- WASM-based, works in any Node.js environment
- Sufficient for this use case (single concurrent writer)

### Why NVIDIA NIM?

- OpenAI-compatible API, easy integration
- Cost-effective compared to some alternatives
- Provider-agnostic abstraction allows easy switching
- Supports structured JSON output via response_format

## License

MIT
