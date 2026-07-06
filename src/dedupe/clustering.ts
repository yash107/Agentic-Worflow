import { TriageResult } from '../triage/triage';
import Storage, { IncidentRecord } from '../storage/database';

export interface DedupeResult {
  shouldAlert: boolean;
  isNewIncident: boolean;
  occurrenceCount: number;
  previousIncidents: IncidentRecord[];
  escalatedSeverity?: 'P1' | 'P2' | 'P3';
}

export class DedupeClustering {
  private storage: Storage;
  private flapSuppressionStrikes: number;
  private flapSuppressionHours: number;

  constructor(storage: Storage, flapSuppressionStrikes: number = 2, flapSuppressionHours: number = 24) {
    this.storage = storage;
    this.flapSuppressionStrikes = flapSuppressionStrikes;
    this.flapSuppressionHours = flapSuppressionHours;
  }

  async processIncident(
    triageResult: TriageResult,
    journey: string,
    step: string,
    timestamp: string
  ): Promise<DedupeResult> {
    // Look for similar incidents in the last N hours
    const similarIncidents = this.storage.getIncidentsByDedupeKey(triageResult.dedupe_key, this.flapSuppressionHours);

    const occurrenceCount = similarIncidents.length + 1; // Include this one

    // Check if this is a flap (repeated occurrences)
    const isFlap = occurrenceCount >= this.flapSuppressionStrikes;

    // P1 incidents always alert immediately
    if (triageResult.severity === 'P1') {
      return {
        shouldAlert: true,
        isNewIncident: similarIncidents.length === 0,
        occurrenceCount,
        previousIncidents: similarIncidents,
        escalatedSeverity: 'P1',
      };
    }

    // For P2/P3, require multiple strikes before alerting (flap suppression)
    if (isFlap) {
      // Escalate to P1 if it's been happening repeatedly
      const escalatedSeverity = occurrenceCount >= 3 ? 'P1' : triageResult.severity;
      return {
        shouldAlert: true,
        isNewIncident: similarIncidents.length === 0,
        occurrenceCount,
        previousIncidents: similarIncidents,
        escalatedSeverity,
      };
    }

    // Not enough occurrences yet - suppress alert
    return {
      shouldAlert: false,
      isNewIncident: similarIncidents.length === 0,
      occurrenceCount,
      previousIncidents: similarIncidents,
    };
  }

  async clusterBySimilarity(incidents: IncidentRecord[], threshold: number = 0.8): Promise<IncidentRecord[][]> {
    // Simple clustering based on dedupe_key similarity
    const clusters: Map<string, IncidentRecord[]> = new Map();

    for (const incident of incidents) {
      const key = incident.dedupe_key;
      if (!clusters.has(key)) {
        clusters.set(key, []);
      }
      clusters.get(key)!.push(incident);
    }

    return Array.from(clusters.values());
  }

  async getIncidentFrequency(dedupeKey: string, hours: number = 24): Promise<number> {
    const incidents = this.storage.getIncidentsByDedupeKey(dedupeKey, hours);
    return incidents.length;
  }

  async shouldEscalate(dedupeKey: string, currentSeverity: 'P1' | 'P2' | 'P3'): Promise<boolean> {
    const frequency = await this.getIncidentFrequency(dedupeKey, 24);

    // Escalate to P1 if:
    // - P2 incident occurs 3+ times in 24h
    // - P3 incident occurs 5+ times in 24h
    if (currentSeverity === 'P2' && frequency >= 3) {
      return true;
    }
    if (currentSeverity === 'P3' && frequency >= 5) {
      return true;
    }

    return false;
  }
}
