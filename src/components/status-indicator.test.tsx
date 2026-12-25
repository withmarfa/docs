// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_MONITORS } from '@/lib/shared';
import { StatusIndicator } from './status-indicator';

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function everyMonitor(up: boolean) {
  return Object.fromEntries(PUBLIC_MONITORS.map((id) => [id, { up }]));
}

async function showWith(body: unknown, ok = true) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok, json: async () => body })),
  );
  await act(async () => {
    root.render(<StatusIndicator />);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return host.querySelector('a');
}

describe('the dot in the docs header', () => {
  it('is green when checks are running and every public monitor is up', async () => {
    const link = await showWith({ stale: false, monitors: everyMonitor(true) });
    expect(link?.getAttribute('aria-label')).toBe('All systems operational');
    expect(host.querySelector('.bg-emerald-500')).not.toBeNull();
  });

  it('is red when checks are running and a public monitor is down', async () => {
    const monitors = { ...everyMonitor(true), docs: { up: false } };
    const link = await showWith({ stale: false, monitors });
    expect(link?.getAttribute('aria-label')).toBe('Service disruption');
    expect(host.querySelector('.bg-red-500')).not.toBeNull();
  });

  it('shows nothing once the checks have stopped, whatever the last monitors said', async () => {
    expect(await showWith({ stale: true, monitors: everyMonitor(true) })).toBeNull();
  });

  it('shows nothing when the answer does not say whether checks are running', async () => {
    expect(await showWith({ monitors: everyMonitor(true) })).toBeNull();
  });

  it.each(PUBLIC_MONITORS)('shows nothing when %s is missing, as when it has not been checked', async (id) => {
    const monitors = everyMonitor(true);
    delete monitors[id];
    expect(await showWith({ stale: false, monitors })).toBeNull();
  });

  it('shows nothing when the status page cannot be read', async () => {
    expect(await showWith({ stale: false, monitors: everyMonitor(true) }, false)).toBeNull();
  });
});
