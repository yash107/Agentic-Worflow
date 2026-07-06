import OpenAI from 'openai';
import { EvidenceBundle } from '../evidence/bundler';

export interface TriageResult {
  is_real_failure: boolean;
  confidence: number;
  severity: 'P1' | 'P2' | 'P3';
  likely_cause: string;
  dedupe_key: string;
  summary: string;
  reasoning?: string;
}

const TRIAGE_SYSTEM_PROMPT = `You are an expert incident triage analyst for web application monitoring. Your task is to analyze evidence from synthetic monitoring runs and determine:

1. Whether this is a real failure or noise/flake
2. The severity (P1 = critical, P2 = high, P3 = medium)
3. The likely root cause
4. A dedupe key for grouping similar incidents
5. A brief summary

You will receive a JSON evidence bundle containing:
- journey and step information
- console logs
- network events
- timing data
- heuristic detection results
- error messages

Respond with a JSON object in this exact format:
{
  "is_real_failure": boolean,
  "confidence": number (0-1),
  "severity": "P1" | "P2" | "P3",
  "likely_cause": string (brief explanation),
  "dedupe_key": string (short identifier for grouping, e.g., "blank-page-home", "timeout-api"),
  "summary": string (1-2 sentence summary),
  "reasoning": string (brief explanation of your decision)
}

Guidelines:
- P1: Site completely down, critical functionality broken, security issues
- P2: Degraded performance, partial functionality broken, UI issues
- P3: Minor issues, cosmetic problems, non-critical errors
- Consider timing context: is this a one-off flake or a pattern?
- Consider detector severity: P1 detectors (blank page, broken nav) should usually be P1 incidents
- Console errors alone may be P3 unless they block functionality
- Slow performance is typically P2 unless severe (>15s) then P1
- Set confidence lower (0.5-0.7) for ambiguous cases, higher (0.8-1.0) for clear failures`;

export class AITriage {
  private provider: 'ollama' | 'nvidia' | 'rule-based';
  private client: OpenAI | null;
  private model: string;
  private ollamaBaseUrl: string;

  constructor(provider: string, config: any) {
    this.provider = provider as 'ollama' | 'nvidia' | 'rule-based';
    this.client = null;
    this.model = '';
    this.ollamaBaseUrl = config.ollamaBaseUrl || 'http://localhost:11434';

    if (provider === 'nvidia') {
      this.client = new OpenAI({
        apiKey: config.nvidiaApiKey,
        baseURL: config.nvidiaBaseUrl,
      });
      this.model = config.nvidiaModel || 'deepseek-ai/deepseek-v4-flash';
    } else if (provider === 'ollama') {
      this.model = config.ollamaModel || 'llama3.2';
    }
  }

  async triage(evidenceBundle: EvidenceBundle): Promise<TriageResult> {
    if (this.provider === 'rule-based') {
      return this.fallbackTriage(evidenceBundle);
    }

    if (this.provider === 'ollama') {
      return this.ollamaTriage(evidenceBundle);
    }

    if (this.provider === 'nvidia' && this.client) {
      return this.nvidiaTriage(evidenceBundle);
    }

    return this.fallbackTriage(evidenceBundle);
  }

  private async nvidiaTriage(evidenceBundle: EvidenceBundle): Promise<TriageResult> {
    try {
      const response = await this.client!.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: TRIAGE_SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(evidenceBundle, null, 2) },
        ],
        temperature: 0,
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error('No content returned from AI');
      }

      const result = JSON.parse(content) as TriageResult;

      // Validate required fields
      if (
        typeof result.is_real_failure !== 'boolean' ||
        typeof result.confidence !== 'number' ||
        !['P1', 'P2', 'P3'].includes(result.severity) ||
        typeof result.likely_cause !== 'string' ||
        typeof result.dedupe_key !== 'string' ||
        typeof result.summary !== 'string'
      ) {
        throw new Error('Invalid response format from AI');
      }

      return result;
    } catch (error) {
      console.error('NVIDIA AI triage failed:', error);
      return this.fallbackTriage(evidenceBundle);
    }
  }

  private async ollamaTriage(evidenceBundle: EvidenceBundle): Promise<TriageResult> {
    try {
      const response = await fetch(`${this.ollamaBaseUrl}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.model,
          prompt: `${TRIAGE_SYSTEM_PROMPT}\n\nEvidence:\n${JSON.stringify(evidenceBundle, null, 2)}`,
          format: 'json',
          stream: false,
        }),
      });

      if (!response.ok) {
        throw new Error(`Ollama API error: ${response.statusText}`);
      }

      const data = await response.json() as { response: string };
      const result = JSON.parse(data.response) as TriageResult;

      // Validate required fields
      if (
        typeof result.is_real_failure !== 'boolean' ||
        typeof result.confidence !== 'number' ||
        !['P1', 'P2', 'P3'].includes(result.severity) ||
        typeof result.likely_cause !== 'string' ||
        typeof result.dedupe_key !== 'string' ||
        typeof result.summary !== 'string'
      ) {
        throw new Error('Invalid response format from Ollama');
      }

      return result;
    } catch (error) {
      console.error('Ollama triage failed:', error);
      return this.fallbackTriage(evidenceBundle);
    }
  }

  private fallbackTriage(evidenceBundle: EvidenceBundle): TriageResult {
    // Simple heuristic fallback when AI fails
    const hasP1Detector = evidenceBundle.detections.some((d) => d.severity === 'P1');
    const hasP2Detector = evidenceBundle.detections.some((d) => d.severity === 'P2');
    const hasError = !!evidenceBundle.error;

    let severity: 'P1' | 'P2' | 'P3' = 'P3';
    if (hasP1Detector || hasError) {
      severity = 'P1';
    } else if (hasP2Detector) {
      severity = 'P2';
    }

    const dedupeKey = `${evidenceBundle.journey}-${evidenceBundle.step}`;

    return {
      is_real_failure: hasP1Detector || hasP2Detector || hasError,
      confidence: 0.6,
      severity,
      likely_cause: 'Heuristic-based classification (AI unavailable)',
      dedupe_key: dedupeKey,
      summary: `Detected ${evidenceBundle.detections.length} issues in ${evidenceBundle.journey}/${evidenceBundle.step}`,
      reasoning: 'AI triage failed, using heuristic fallback',
    };
  }
}
