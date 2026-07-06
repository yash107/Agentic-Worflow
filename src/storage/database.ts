import initSqlJs from 'sql.js';
import * as fs from 'fs';
import * as path from 'path';

export interface RunRecord {
  id?: number;
  timestamp: string;
  journey: string;
  status: 'success' | 'failure';
  duration_ms: number;
  screenshot_path?: string;
  ttfb_ms?: number;
  dom_content_loaded_ms?: number;
  load_ms?: number;
}

export interface IncidentRecord {
  id?: number;
  timestamp: string;
  journey: string;
  step: string;
  severity: 'P1' | 'P2' | 'P3';
  is_real_failure: boolean;
  confidence: number;
  likely_cause: string;
  dedupe_key: string;
  summary: string;
  screenshot_path?: string;
  resolved: boolean;
}

class Storage {
  private db: any = null;
  private dbPath: string;

  constructor(dbPath: string = './monitoring.db') {
    this.dbPath = dbPath;
  }

  async initialize(): Promise<void> {
    const SQL = await initSqlJs();

    // Load existing DB or create new one
    if (fs.existsSync(this.dbPath)) {
      const buffer = fs.readFileSync(this.dbPath);
      this.db = new SQL.Database(buffer);
    } else {
      this.db = new SQL.Database();
      this.createTables();
      this.save();
    }
  }

  private createTables(): void {
    if (!this.db) throw new Error('Database not initialized');

    // Runs table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT NOT NULL,
        journey TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER NOT NULL,
        screenshot_path TEXT,
        ttfb_ms INTEGER,
        dom_content_loaded_ms INTEGER,
        load_ms INTEGER
      )
    `);

    // Incidents table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS incidents (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        timestamp TEXT NOT NULL,
        journey TEXT NOT NULL,
        step TEXT NOT NULL,
        severity TEXT NOT NULL,
        is_real_failure INTEGER NOT NULL,
        confidence REAL NOT NULL,
        likely_cause TEXT NOT NULL,
        dedupe_key TEXT NOT NULL,
        summary TEXT NOT NULL,
        screenshot_path TEXT,
        resolved INTEGER DEFAULT 0
      )
    `);

    // Create indexes for common queries
    this.db.run('CREATE INDEX IF NOT EXISTS idx_runs_timestamp ON runs(timestamp)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_incidents_timestamp ON incidents(timestamp)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_incidents_resolved ON incidents(resolved)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_incidents_dedupe ON incidents(dedupe_key)');
  }

  private save(): void {
    if (!this.db) throw new Error('Database not initialized');
    const data = this.db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(this.dbPath, buffer);
  }

  insertRun(run: RunRecord): number {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare(`
      INSERT INTO runs (timestamp, journey, status, duration_ms, screenshot_path, ttfb_ms, dom_content_loaded_ms, load_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run([
      run.timestamp,
      run.journey,
      run.status,
      run.duration_ms,
      run.screenshot_path || null,
      run.ttfb_ms || null,
      run.dom_content_loaded_ms || null,
      run.load_ms || null,
    ]);

    const lastId = this.db.exec('SELECT last_insert_rowid() as id')[0].values[0][0] as number;
    this.save();
    return lastId;
  }

  insertIncident(incident: IncidentRecord): number {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare(`
      INSERT INTO incidents (timestamp, journey, step, severity, is_real_failure, confidence, likely_cause, dedupe_key, summary, screenshot_path, resolved)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run([
      incident.timestamp,
      incident.journey,
      incident.step,
      incident.severity,
      incident.is_real_failure ? 1 : 0,
      incident.confidence,
      incident.likely_cause,
      incident.dedupe_key,
      incident.summary,
      incident.screenshot_path || null,
      incident.resolved ? 1 : 0,
    ]);

    const lastId = this.db.exec('SELECT last_insert_rowid() as id')[0].values[0][0] as number;
    this.save();
    return lastId;
  }

  getRecentRuns(limit: number = 50): RunRecord[] {
    if (!this.db) throw new Error('Database not initialized');

    const results = this.db.exec(`
      SELECT * FROM runs
      ORDER BY timestamp DESC
      LIMIT ${limit}
    `);

    const runs: RunRecord[] = [];

    if (results.length > 0) {
      const columns = results[0].columns;
      const values = results[0].values;

      for (const row of values) {
        const record: any = {};
        columns.forEach((col: string, i: number) => {
          record[col] = row[i];
        });
        runs.push({
          id: record.id as number,
          timestamp: record.timestamp as string,
          journey: record.journey as string,
          status: record.status as 'success' | 'failure',
          duration_ms: record.duration_ms as number,
          screenshot_path: record.screenshot_path as string | undefined,
          ttfb_ms: record.ttfb_ms as number | undefined,
          dom_content_loaded_ms: record.dom_content_loaded_ms as number | undefined,
          load_ms: record.load_ms as number | undefined,
        });
      }
    }

    return runs;
  }

  getRecentIncidents(hours: number = 24): IncidentRecord[] {
    if (!this.db) throw new Error('Database not initialized');

    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

    const results = this.db.exec(`
      SELECT * FROM incidents
      WHERE timestamp > '${cutoffTime}'
      ORDER BY timestamp DESC
    `);

    const incidents: IncidentRecord[] = [];

    if (results.length > 0) {
      const columns = results[0].columns;
      const values = results[0].values;

      for (const row of values) {
        const record: any = {};
        columns.forEach((col: string, i: number) => {
          record[col] = row[i];
        });
        incidents.push({
          id: record.id as number,
          timestamp: record.timestamp as string,
          journey: record.journey as string,
          step: record.step as string,
          severity: record.severity as 'P1' | 'P2' | 'P3',
          is_real_failure: record.is_real_failure === 1,
          confidence: record.confidence as number,
          likely_cause: record.likely_cause as string,
          dedupe_key: record.dedupe_key as string,
          summary: record.summary as string,
          screenshot_path: record.screenshot_path as string | undefined,
          resolved: record.resolved === 1,
        });
      }
    }

    return incidents;
  }

  getOpenIncidents(): IncidentRecord[] {
    if (!this.db) throw new Error('Database not initialized');

    const results = this.db.exec(`
      SELECT * FROM incidents
      WHERE resolved = 0
      ORDER BY timestamp DESC
    `);

    const incidents: IncidentRecord[] = [];

    if (results.length > 0) {
      const columns = results[0].columns;
      const values = results[0].values;

      for (const row of values) {
        const record: any = {};
        columns.forEach((col: string, i: number) => {
          record[col] = row[i];
        });
        incidents.push({
          id: record.id as number,
          timestamp: record.timestamp as string,
          journey: record.journey as string,
          step: record.step as string,
          severity: record.severity as 'P1' | 'P2' | 'P3',
          is_real_failure: record.is_real_failure === 1,
          confidence: record.confidence as number,
          likely_cause: record.likely_cause as string,
          dedupe_key: record.dedupe_key as string,
          summary: record.summary as string,
          screenshot_path: record.screenshot_path as string | undefined,
          resolved: record.resolved === 1,
        });
      }
    }

    return incidents;
  }

  getIncidentsByDedupeKey(dedupeKey: string, hours: number = 24): IncidentRecord[] {
    if (!this.db) throw new Error('Database not initialized');

    const cutoffTime = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
    const escapedKey = dedupeKey.replace(/'/g, "''");

    const results = this.db.exec(`
      SELECT * FROM incidents
      WHERE dedupe_key = '${escapedKey}' AND timestamp > '${cutoffTime}'
      ORDER BY timestamp DESC
    `);

    const incidents: IncidentRecord[] = [];

    if (results.length > 0) {
      const columns = results[0].columns;
      const values = results[0].values;

      for (const row of values) {
        const record: any = {};
        columns.forEach((col: string, i: number) => {
          record[col] = row[i];
        });
        incidents.push({
          id: record.id as number,
          timestamp: record.timestamp as string,
          journey: record.journey as string,
          step: record.step as string,
          severity: record.severity as 'P1' | 'P2' | 'P3',
          is_real_failure: record.is_real_failure === 1,
          confidence: record.confidence as number,
          likely_cause: record.likely_cause as string,
          dedupe_key: record.dedupe_key as string,
          summary: record.summary as string,
          screenshot_path: record.screenshot_path as string | undefined,
          resolved: record.resolved === 1,
        });
      }
    }

    return incidents;
  }

  markIncidentResolved(incidentId: number): void {
    if (!this.db) throw new Error('Database not initialized');

    const stmt = this.db.prepare('UPDATE incidents SET resolved = 1 WHERE id = ?');
    stmt.run([incidentId]);
    stmt.free();
    this.save();
  }

  exportToJson(): { runs: RunRecord[]; incidents: IncidentRecord[] } {
    return {
      runs: this.getRecentRuns(1000),
      incidents: this.getRecentIncidents(168), // 7 days
    };
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

export default Storage;
