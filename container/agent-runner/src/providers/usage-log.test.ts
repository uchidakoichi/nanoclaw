import { describe, it, expect, afterEach } from 'bun:test';
import fs from 'fs';
import os from 'os';
import path from 'path';

import { appendUsageRecord, buildUsageRecord, usageLogPath } from './usage-log.js';

const tmpDirs: string[] = [];
afterEach(() => {
  for (const d of tmpDirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
  delete process.env.NANOCLAW_USAGE_LOG;
});

describe('buildUsageRecord', () => {
  it('extracts usage by billing class, turns, cost and models', () => {
    const rec = buildUsageRecord(
      {
        type: 'result',
        subtype: 'success',
        is_error: false,
        num_turns: 4,
        duration_ms: 12345,
        total_cost_usd: 0.0421,
        usage: {
          input_tokens: 12,
          cache_creation_input_tokens: 3000,
          cache_read_input_tokens: 45000,
          output_tokens: 800,
        },
        modelUsage: { 'claude-opus-5-5': {}, 'claude-haiku-5-5': {} },
      },
      new Date('2026-12-09T00:00:00Z'),
    );
    expect(rec).toEqual({
      ts: '2026-12-09T00:00:00.000Z',
      subtype: 'success',
      is_error: false,
      num_turns: 4,
      duration_ms: 12345,
      total_cost_usd: 0.0421,
      models: ['claude-haiku-5-5', 'claude-opus-5-5'],
      input_tokens: 12,
      cache_creation_input_tokens: 3000,
      cache_read_input_tokens: 45000,
      output_tokens: 800,
    });
  });

  it('keeps error subtypes and tolerates missing fields', () => {
    const rec = buildUsageRecord({ type: 'result', subtype: 'error_max_turns', is_error: true });
    expect(rec.subtype).toBe('error_max_turns');
    expect(rec.is_error).toBe(true);
    expect(rec.num_turns).toBeNull();
    expect(rec.total_cost_usd).toBeNull();
    expect(rec.models).toEqual([]);
    expect(rec.input_tokens).toBe(0);
    expect(rec.output_tokens).toBe(0);
  });
});

describe('appendUsageRecord', () => {
  it('appends one JSON line per record', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-log-'));
    tmpDirs.push(dir);
    const file = path.join(dir, 'usage.jsonl');
    process.env.NANOCLAW_USAGE_LOG = file;
    expect(usageLogPath()).toBe(file);

    expect(appendUsageRecord(buildUsageRecord({ subtype: 'success', num_turns: 1 }))).toBe(true);
    expect(appendUsageRecord(buildUsageRecord({ subtype: 'success', num_turns: 2 }))).toBe(true);

    const lines = fs.readFileSync(file, 'utf-8').trim().split('\n');
    expect(lines.length).toBe(2);
    expect(JSON.parse(lines[1]).num_turns).toBe(2);
  });

  it('returns false instead of throwing when the directory is missing', () => {
    expect(appendUsageRecord(buildUsageRecord({}), '/nonexistent-dir-xyz/usage.jsonl')).toBe(false);
  });
});
