import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type ToggleEvent } from 'react';

export function Controls({ children }: { children: ReactNode }) {
  return <div className="marfa-ix-controls">{children}</div>;
}

export type Option<T extends string> = { id: T; label: ReactNode };

export function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="marfa-ix-group" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className="marfa-ix-button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

const EDGE = 8;

export function menuLeft(buttonLeft: number, listWidth: number, viewportWidth: number): number {
  return Math.max(EDGE, Math.min(buttonLeft, viewportWidth - EDGE - listWidth));
}

// The list opens as a popover in the top layer, which the scrolling button row cannot clip.
export function Menu<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly Option<T>[];
  value: T;
  onChange: (id: T) => void;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const dismiss = () => list.current?.hidePopover();
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
    };
  }, [open]);

  // The list has no width until shown, so it is kept inside the viewport in the next frame, before first paint.
  function place(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState !== 'open' || !button.current || !list.current) return;
    const rect = button.current.getBoundingClientRect();
    const element = list.current;
    element.style.top = `${rect.bottom + 4}px`;
    element.style.left = `${rect.left}px`;
    element.style.minWidth = `${rect.width}px`;
    requestAnimationFrame(() => {
      const viewport = document.documentElement.clientWidth;
      element.style.left = `${menuLeft(rect.left, element.offsetWidth, viewport)}px`;
    });
  }

  function close() {
    list.current?.hidePopover();
    button.current?.focus();
  }

  function toggled(event: ToggleEvent<HTMLDivElement>) {
    const isOpen = event.newState === 'open';
    setOpen(isOpen);
    if (isOpen) items.current[Math.max(0, options.findIndex((option) => option.id === value))]?.focus();
  }

  function move(event: KeyboardEvent<HTMLDivElement>) {
    const index = items.current.findIndex((item) => item === document.activeElement);
    const last = options.length - 1;
    const next =
      event.key === 'ArrowDown'
        ? Math.min(last, index + 1)
        : event.key === 'ArrowUp'
          ? Math.max(0, index - 1)
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : null;
    if (next === null) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') list.current?.hidePopover();
      return;
    }
    event.preventDefault();
    items.current[next]?.focus();
  }

  const current = options.find((option) => option.id === value);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="marfa-ix-button marfa-ix-menu"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${label}: ${typeof current?.label === 'string' ? current.label : value}`}
      >
        <span className="marfa-ix-menu-value">
          {options.map((option) => (
            <span key={option.id} aria-hidden="true" data-current={option.id === value || undefined}>
              {option.label}
            </span>
          ))}
        </span>
        <ChevronDown aria-hidden="true" />
      </button>
      <div
        ref={list}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        className="marfa-ix-menu-list"
        onBeforeToggle={place}
        onToggle={toggled}
        onKeyDown={move}
      >
        {options.map((option, index) => (
          <button
            key={option.id}
            ref={(node) => {
              items.current[index] = node;
            }}
            type="button"
            role="menuitemradio"
            aria-checked={option.id === value}
            onClick={() => {
              onChange(option.id);
              close();
            }}
          >
            {option.label}
            <Check aria-hidden="true" />
          </button>
        ))}
      </div>
    </>
  );
}

export function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split('`').map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part))}
    </>
  );
}

export function Swap<T extends string>({
  values,
  current,
  className,
}: {
  values: Record<T, ReactNode>;
  current: T;
  className?: string;
}) {
  return (
    <span className={className ? `marfa-ix-swap ${className}` : 'marfa-ix-swap'}>
      {(Object.keys(values) as T[]).map((key) => (
        <span key={key} aria-hidden={key !== current || undefined} data-current={key === current || undefined}>
          {values[key]}
        </span>
      ))}
    </span>
  );
}

export function Result<T extends string>({ messages, current }: { messages: Record<T, string>; current: T }) {
  const values = Object.fromEntries(
    (Object.keys(messages) as T[]).map((key) => [key, <Inline key={key} text={messages[key]} />]),
  ) as Record<T, ReactNode>;
  return (
    <>
      <p className="marfa-ix-result">
        <Swap values={values} current={current} />
      </p>
      <p className="marfa-ix-live" aria-live="polite">
        {messages[current].replaceAll('`', '')}
      </p>
    </>
  );
}
