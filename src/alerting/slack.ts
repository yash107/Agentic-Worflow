import axios from 'axios';
import { TriageResult } from '../triage/triage';
import { EvidenceBundle } from '../evidence/bundler';

export interface SlackAlert {
  webhookUrl: string;
  severity: 'P1' | 'P2' | 'P3';
  journey: string;
  step: string;
  summary: string;
  likelyCause: string;
  screenshotUrl?: string;
  timestamp: string;
  occurrenceCount?: number;
  escalatedSeverity?: 'P1' | 'P2' | 'P3';
}

export class SlackAlerter {
  private webhookUrl: string;
  private rateLimitMs: number;
  private lastAlertTime: number = 0;

  constructor(webhookUrl: string, rateLimitMs: number = 60000) {
    this.webhookUrl = webhookUrl;
    this.rateLimitMs = rateLimitMs;
  }

  async sendAlert(alert: SlackAlert): Promise<boolean> {
    // Rate limiting
    const now = Date.now();
    if (now - this.lastAlertTime < this.rateLimitMs) {
      console.log(`Slack alert rate limited. Last alert ${now - this.lastAlertTime}ms ago (min ${this.rateLimitMs}ms)`);
      return false;
    }

    try {
      const color = this.getSeverityColor(alert.escalatedSeverity || alert.severity);
      const emoji = this.getSeverityEmoji(alert.escalatedSeverity || alert.severity);

      const blocks = [
        {
          type: 'header',
          text: {
            type: 'plain_text',
            text: `${emoji} ${alert.escalatedSeverity || alert.severity} Alert: ${alert.journey}/${alert.step}`,
            emoji: true,
          },
        },
        {
          type: 'section',
          fields: [
            {
              type: 'mrkdwn',
              text: `*Severity:*\n${alert.escalatedSeverity || alert.severity}`,
            },
            {
              type: 'mrkdwn',
              text: `*Time:*\n${new Date(alert.timestamp).toLocaleString()}`,
            },
          ],
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Summary:*\n${alert.summary}`,
          },
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Likely Cause:*\n${alert.likelyCause}`,
          },
        },
      ];

      if (alert.occurrenceCount && alert.occurrenceCount > 1) {
        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Occurrences:* This is the ${alert.occurrenceCount}th time this issue has been detected in the last 24 hours.`,
          },
        });
      }

      if (alert.escalatedSeverity && alert.escalatedSeverity !== alert.severity) {
        blocks.push({
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `⚠️ *Escalated from ${alert.severity} to ${alert.escalatedSeverity} due to repeated occurrences*`,
          },
        });
      }

      const payload = {
        attachments: [
          {
            color,
            blocks,
            footer: 'Synthetic Monitoring Agent',
            ts: Math.floor(new Date(alert.timestamp).getTime() / 1000),
          },
        ],
      };

      await axios.post(this.webhookUrl, payload);
      this.lastAlertTime = now;
      console.log(`Slack alert sent for ${alert.journey}/${alert.step}`);
      return true;
    } catch (error) {
      console.error('Failed to send Slack alert:', error);
      return false;
    }
  }

  async sendAlertFromTriage(
    triageResult: TriageResult,
    evidenceBundle: EvidenceBundle,
    occurrenceCount: number = 1,
    escalatedSeverity?: 'P1' | 'P2' | 'P3'
  ): Promise<boolean> {
    const alert: SlackAlert = {
      webhookUrl: this.webhookUrl,
      severity: triageResult.severity,
      journey: evidenceBundle.journey,
      step: evidenceBundle.step,
      summary: triageResult.summary,
      likelyCause: triageResult.likely_cause,
      screenshotUrl: evidenceBundle.screenshot,
      timestamp: evidenceBundle.timestamp,
      occurrenceCount,
      escalatedSeverity,
    };

    return this.sendAlert(alert);
  }

  private getSeverityColor(severity: 'P1' | 'P2' | 'P3'): string {
    switch (severity) {
      case 'P1':
        return '#FF0000'; // Red
      case 'P2':
        return '#FFA500'; // Orange
      case 'P3':
        return '#FFFF00'; // Yellow
      default:
        return '#808080'; // Gray
    }
  }

  private getSeverityEmoji(severity: 'P1' | 'P2' | 'P3'): string {
    switch (severity) {
      case 'P1':
        return '🚨';
      case 'P2':
        return '⚠️';
      case 'P3':
        return '🔔';
      default:
        return 'ℹ️';
    }
  }
}
