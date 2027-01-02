#!/usr/bin/env node
/**
 * Zero-dependency stdio MCP bridge for ATELIER 3D.
 * Forwards newline-delimited JSON-RPC 2.0 messages to the hosted HTTP MCP endpoint.
 */
import readline from 'node:readline';

const MCP_URL = process.env.ATELIER_MCP_URL || 'https://atelier.hasanyahsi.com/api/mcp';

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

const pending = [];

async function handleLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return;

  let parsed = null;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    process.stdout.write(
      JSON.stringify({
        jsonrpc: '2.0',
        id: null,
        error: { code: -32700, message: 'Parse error: invalid JSON' },
      }) + '\n'
    );
    return;
  }

  const isNotification =
    parsed && typeof parsed === 'object' && (parsed.id === undefined || parsed.id === null);

  try {
    const res = await fetch(MCP_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(parsed),
    });

    if (res.status === 202 || res.status === 204 || isNotification) {
      return;
    }

    const text = await res.text();
    if (text.trim()) {
      process.stdout.write(text.trim() + '\n');
    } else if (!res.ok) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: parsed?.id ?? null,
          error: { code: -32000, message: `Upstream HTTP ${res.status}` },
        }) + '\n'
      );
    }
  } catch (err) {
    if (!isNotification) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: parsed?.id ?? null,
          error: {
            code: -32000,
            message: err instanceof Error ? err.message : 'Network error calling ATELIER MCP',
          },
        }) + '\n'
      );
    }
  }
}

rl.on('line', (line) => {
  const task = handleLine(line);
  pending.push(task);
});

rl.on('close', async () => {
  await Promise.allSettled(pending);
});
