import fs from 'fs';

/**
 * Per-turn usage record, appended as one JSON line per SDK `result` message.
 *
 * Container stderr only reaches the host log at debug level, so usage is
 * written to the session directory (`/workspace`, host-visible as
 * data/v2-sessions/<agent-group>/<session>/) instead. Lets cost per task,
 * cache hit rate and errored/capped turns be measured per model.
 */
export interface UsageRecord {
  ts: string;
  subtype: string | null;
  is_error: boolean | null;
  num_turns: number | null;
  duration_ms: number | null;
  total_cost_usd: number | null;
  models: string[];
  input_tokens: number;
  cache_creation_input_tokens: number;
  cache_read_input_tokens: number;
  output_tokens: number;
}

export function usageLogPath(): string {
  return process.env.NANOCLAW_USAGE_LOG || '/workspace/usage.jsonl';
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** Build a usage record from an SDK `result` message. Unknown fields become null / 0. */
export function buildUsageRecord(message: unknown, now: Date = new Date()): UsageRecord {
  const m = (message ?? {}) as Record<string, unknown>;
  const u = (m.usage ?? {}) as Record<string, unknown>;
  const modelUsage = m.modelUsage;
  return {
    ts: now.toISOString(),
    subtype: typeof m.subtype === 'string' ? m.subtype : null,
    is_error: typeof m.is_error === 'boolean' ? m.is_error : null,
    num_turns: num(m.num_turns),
    duration_ms: num(m.duration_ms),
    total_cost_usd: num(m.total_cost_usd),
    models: modelUsage && typeof modelUsage === 'object' ? Object.keys(modelUsage).sort() : [],
    input_tokens: num(u.input_tokens) ?? 0,
    cache_creation_input_tokens: num(u.cache_creation_input_tokens) ?? 0,
    cache_read_input_tokens: num(u.cache_read_input_tokens) ?? 0,
    output_tokens: num(u.output_tokens) ?? 0,
  };
}

/** Append one record. Best-effort: returns false (never throws) on failure. */
export function appendUsageRecord(record: UsageRecord, filePath: string = usageLogPath()): boolean {
  try {
    fs.appendFileSync(filePath, JSON.stringify(record) + '\n');
    return true;
  } catch {
    return false;
  }
}
