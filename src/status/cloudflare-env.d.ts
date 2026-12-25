// Declared by hand: the `wrangler types` output is gitignored and huge. If full runtime types are ever committed for this target, delete this file, since two declarations of one module do not merge.
declare module 'cloudflare:workers' {
  export const env: {
    UPTIMEFLARE_D1: {
      prepare(query: string): {
        all<T>(): Promise<{ results: T[] }>;
      };
    };
  };
}
