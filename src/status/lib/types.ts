// A reader's copy of the checker's contract (the checker is another repository), not a definition of it: nothing here may be assumed present because the type says so; see `parseState`.

export type IncidentRecord = {
  start: number[];
  end: number | null;
  error: string[];
};

export type LatencyRecord = {
  time: number;
  ping: number;
  loc: string;
};

// Columnar: incidents are three parallel arrays; latency is hex-packed little-endian integers with run-length-encoded colo.
export type CompactedState = {
  lastUpdate: number;
  overallUp: number;
  overallDown: number;
  incident: Record<
    string,
    {
      start: number[][];
      end: (number | null)[];
      error: string[][];
    }
  >;
  latency: Record<
    string,
    {
      loc: { v: string[]; c: number[] };
      ping: string;
      time: string;
    }
  >;
};

// Epoch seconds, a time in which nothing was checking.
export type Gap = {
  start: number;
  end: number;
};

export type PageMeta = {
  title?: string;
  // Absent on a store written before the checker recorded it: the reader treats that as "cannot vouch for any of it".
  since?: number;
  group?: Record<string, string[]>;
  monitors: {
    id: string;
    name: string;
    tooltip?: string;
    statusPageLink?: string;
    // Absent on an older store or an unlabeled monitor, where the document-level `since` is the best answer, though it paints a monitor added later green for days it did not exist.
    since?: number;
  }[];
  // Only the entries `parseMeta` accepted, in the order written.
  gaps?: Gap[];
  maintenances: unknown[];
};
