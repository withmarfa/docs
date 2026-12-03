import { Children, isValidElement, type CSSProperties, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@withmarfa/docs-kit';

// Static and server-rendered; below 34rem of figure width every horizontal layout becomes a column.
export function Figure({
  label,
  caption,
  children,
  className,
}: {
  label?: string;
  caption?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure className={cn('marfa-fig not-prose', className)} aria-label={caption ? undefined : label}>
      <div className="marfa-fig-body">{children}</div>
      {caption ? <figcaption className="marfa-fig-caption">{caption}</figcaption> : null}
    </figure>
  );
}

export type Tone = 'default' | 'accent' | 'dashed';

export function Box({
  title,
  subtitle,
  icon: Icon,
  tone = 'default',
  aside,
  children,
  className,
  highlight,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  aside?: ReactNode;
  children?: ReactNode;
  className?: string;
  highlight?: boolean;
}) {
  return (
    <div className={cn('marfa-fig-box', className)} data-tone={tone} data-highlight={highlight || undefined}>
      <div className="marfa-fig-box-title">
        {Icon ? <Icon aria-hidden="true" /> : null}
        <span className="marfa-fig-box-name">{title}</span>
        {aside ? <span className="marfa-fig-box-aside">{aside}</span> : null}
      </div>
      {subtitle ? <div className="marfa-fig-box-subtitle">{subtitle}</div> : null}
      {children ? <div className="marfa-fig-box-content">{children}</div> : null}
    </div>
  );
}

export function Group({
  label,
  subtitle,
  icon: Icon,
  tone = 'default',
  children,
  className,
}: {
  label: ReactNode;
  subtitle?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('marfa-fig-group', className)} data-tone={tone}>
      <div className="marfa-fig-group-head">
        <div className="marfa-fig-group-label">
          {Icon ? <Icon aria-hidden="true" /> : null}
          <span>{label}</span>
        </div>
        {subtitle ? <div className="marfa-fig-group-subtitle">{subtitle}</div> : null}
      </div>
      <div className="marfa-fig-group-body">{children}</div>
    </div>
  );
}

export function Chip({ children, icon: Icon }: { children: ReactNode; icon?: LucideIcon }) {
  return (
    <span className="marfa-fig-chip">
      {Icon ? <Icon aria-hidden="true" /> : null}
      {children}
    </span>
  );
}

export type ArrowDirection = 'forward' | 'back' | 'both' | 'none';

export type Axis = 'auto' | 'across' | 'down';

export function ArrowHead({ end = 'end' }: { end?: 'start' | 'end' }) {
  return (
    <svg className="marfa-fig-head" data-end={end} viewBox="0 0 8 8" aria-hidden="true" focusable="false">
      <path d="M0 0.5 L7.5 4 L0 7.5 Z" />
    </svg>
  );
}

export function Arrow({
  label,
  direction = 'forward',
  dashed = false,
  axis = 'auto',
  className,
}: {
  label?: ReactNode;
  direction?: ArrowDirection;
  dashed?: boolean;
  axis?: Axis;
  className?: string;
}) {
  return (
    <div
      className={cn('marfa-fig-arrow', className)}
      data-axis={axis}
      data-direction={direction}
      data-dashed={dashed || undefined}
    >
      <span className="marfa-fig-arrow-track" aria-hidden="true">
        {direction === 'back' || direction === 'both' ? <ArrowHead end="start" /> : null}
        <span className="marfa-fig-arrow-line" />
        {direction === 'forward' || direction === 'both' ? <ArrowHead end="end" /> : null}
      </span>
      {label ? <span className="marfa-fig-arrow-label">{label}</span> : null}
    </div>
  );
}

export function Flow({
  axis = 'auto',
  align = 'center',
  children,
  className,
}: {
  axis?: Axis;
  align?: 'center' | 'stretch' | 'start';
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('marfa-fig-flow', className)} data-axis={axis} data-align={align}>
      {children}
    </div>
  );
}

// A branch with its own arrowhead or label draws it on the bus, so keep `stack="never"` on branches that have one.
export function Branch({ children }: { head?: BranchHead; label?: ReactNode; children: ReactNode }) {
  return <>{children}</>;
}

export type BranchHead = 'root' | 'child' | 'none';

// Without a `root`, the stem joins whatever sits just before (or after) the branches.
export function Branches({
  root,
  rootAt = 'top',
  head = 'none',
  stack = 'auto',
  children,
  className,
}: {
  root?: ReactNode;
  rootAt?: 'top' | 'bottom';
  head?: BranchHead;
  stack?: 'auto' | 'never';
  children: ReactNode;
  className?: string;
}) {
  const kids = Children.toArray(children).filter(isValidElement);
  const legs = kids.map((kid) => {
    const own = kid.type === Branch ? (kid.props as { head?: BranchHead; label?: ReactNode }) : {};
    return { head: own.head ?? head, label: own.label };
  });
  const toRoot = legs.every((leg) => leg.head === 'root');
  const style = { '--marfa-fig-n': kids.length } as CSSProperties;

  const stem = (
    <div className="marfa-fig-stem" aria-hidden="true">
      {toRoot ? <ArrowHead end={rootAt === 'top' ? 'start' : 'end'} /> : null}
    </div>
  );
  const bus = (
    <div className="marfa-fig-bus" aria-hidden={legs.some((leg) => leg.label) ? undefined : true}>
      {legs.map((leg, index) => (
        <div key={index} className="marfa-fig-leg" data-head={toRoot ? 'none' : leg.head}>
          {!toRoot && leg.head !== 'none' ? (
            <ArrowHead end={(leg.head === 'root') === (rootAt === 'top') ? 'start' : 'end'} />
          ) : null}
          {leg.label ? <span className="marfa-fig-leg-label">{leg.label}</span> : null}
        </div>
      ))}
    </div>
  );
  const children_ = (
    <div className="marfa-fig-kids">
      {kids.map((kid, index) => (
        <div key={index} className="marfa-fig-kid" data-head={toRoot ? 'none' : legs[index].head}>
          {kid}
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={cn('marfa-fig-branches', className)}
      data-root-at={rootAt}
      data-stack={stack}
      data-rooted={root ? true : undefined}
      data-to-root={toRoot || undefined}
      style={style}
    >
      {rootAt === 'top' ? (
        <>
          {root ? <div className="marfa-fig-root">{root}</div> : null}
          {stem}
          {bus}
          {children_}
        </>
      ) : (
        <>
          {children_}
          {bus}
          {stem}
          {root ? <div className="marfa-fig-root">{root}</div> : null}
        </>
      )}
    </div>
  );
}
