import type { StatusView } from './state';
import { joinNames } from './events';

export type Tone = 'up' | 'down' | 'stopped' | 'pending';

// The page's heading and the feed's current entry say the same thing in the same words.
export function statusHeadline(view: StatusView): { tone: Tone; title: string } {
  if (view.stale) return { tone: 'stopped', title: 'Checks have stopped' };

  if (view.downCount > 0) {
    return {
      tone: 'down',
      title: `${view.downCount} of ${view.monitors.length} systems down`,
    };
  }

  if (view.uncheckedCount > 0) {
    const unchecked = view.monitors.filter((monitor) => monitor.status === 'unchecked');
    return {
      tone: 'pending',
      title: `${joinNames(unchecked.map((monitor) => monitor.name))} ${
        unchecked.length === 1 ? 'has' : 'have'
      } not been checked yet`,
    };
  }

  return { tone: 'up', title: 'All systems operational' };
}
