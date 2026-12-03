import type { ReactNode } from 'react';
import { Box, Figure } from './figure';

export type Outcome = 'merged' | 'conflict' | 'copy';

export type Case = 'title' | 'body' | 'auto';

export const cases: readonly { id: Case; label: ReactNode }[] = [
  { id: 'title', label: 'Title changed' },
  { id: 'body', label: 'Body changed' },
  {
    id: 'auto',
    label: (
      <>
        Body changed, <code>conflict=auto</code>
      </>
    ),
  },
];

// Facts from marfa's conformance: versions/merge-stale, collision-omitted, stale-collision, auto-keep-both, copy-written and refused-keeps-history.
export function outcome(current: Case): Outcome {
  return current === 'title' ? 'merged' : current === 'body' ? 'conflict' : 'copy';
}

const theirs = 'Theirs';

export function answer(current: Case) {
  const result = outcome(current);
  return {
    status: result === 'conflict' ? '409 version_conflict' : '200',
    title: result === 'merged' ? theirs : 'Unchanged',
    body: result === 'merged' ? 'Yours' : theirs,
    copy: result === 'copy' ? 'Yours' : 'None',
  };
}

export function VersionOutcome({ caption }: { caption?: ReactNode }) {
  return (
    <Figure
      label="What Marfa does with a write that names an older version, in three cases"
      caption={caption}
      className="marfa-vo"
    >
      {cases.map((item) => {
        const result = outcome(item.id);
        const after = answer(item.id);
        return (
          <Box
            key={item.id}
            className="marfa-ix-box"
            tone={result === 'conflict' ? 'dashed' : 'default'}
            title={item.label}
            subtitle={<code>{after.status}</code>}
          >
            <dl className="marfa-ix-rows">
              <div>
                <dt>
                  <code>title</code>
                </dt>
                <dd>{after.title}</dd>
              </div>
              <div data-lit={result === 'merged' || undefined}>
                <dt>
                  <code>body</code>
                </dt>
                <dd>{after.body}</dd>
              </div>
              <div data-lit={result === 'copy' || undefined}>
                <dt>Conflicted copy</dt>
                <dd>{after.copy}</dd>
              </div>
            </dl>
          </Box>
        );
      })}
    </Figure>
  );
}
