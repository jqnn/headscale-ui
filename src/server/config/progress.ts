import "server-only";

type Step = "check" | "restart" | "wait";
type State = { step: Step; since: number; limitMs: number; undo: boolean };

let state: State | null = null;

/**
 * Notes what a longer change is doing right now, so that the browser can say
 * so while it waits. There is only ever one at a time.
 */
export function working(step: Step, { limitMs = 0, undo = false } = {}) {
  state = { step, since: Date.now(), limitMs, undo };
}

export function finished() {
  state = null;
}

export function progress() {
  if (!state) return null;
  const { step, since, limitMs, undo } = state;
  const passed = Math.max(0, Date.now() - since);
  return {
    step,
    /** The new state did not work, the old one is coming back. */
    undo,
    /** Only for steps with a limit: how much of it is used up, 0 to 1. */
    share: limitMs ? Math.min(1, passed / limitMs) : 0,
    secondsLeft: Math.ceil(Math.max(0, limitMs - passed) / 1000),
  };
}
