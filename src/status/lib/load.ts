import { createServerFn } from '@tanstack/react-start';
import { readStore } from './store';
import { PUBLIC_MONITORS, buildView, parseMeta, parseState } from './state';
import type { StatusView } from './state';

export type StatusPayload = {
  view: StatusView;
  /** The server's clock at render, so relative times agree after hydration. */
  now: number;
};

// A route loader runs on both sides; a server function keeps the store module and its runtime import out of the browser bundle.
export const loadStatus = createServerFn().handler(async (): Promise<StatusPayload> => {
  const raw = await readStore();
  const now = Math.floor(Date.now() / 1000);
  return {
    view: buildView(parseState(raw.state), parseMeta(raw.meta), PUBLIC_MONITORS, now),
    now,
  };
});
