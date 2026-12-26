type Turn = <T>(work: () => Promise<T>) => Promise<T>;

/** Work given to it runs in order, never two pieces at the same time. */
export function oneByOne(): Turn {
  let last: Promise<unknown> = Promise.resolve();
  return (work) => {
    // If one fails, that is no reason to skip the next.
    const run = last.then(work);
    last = run.catch(() => undefined);
    return run;
  };
}

/**
 * Pages and background work are bundled separately, each with its own copy of
 * every module. A queue that both must respect therefore lives on globalThis.
 */
const shared = globalThis as { headscaleUiQueues?: Map<string, Turn> };

/** Like `oneByOne`, but the same queue for everyone who asks for `name`. */
export function sharedOneByOne(name: string) {
  const queues = (shared.headscaleUiQueues ??= new Map<string, Turn>());
  let turn = queues.get(name);
  if (!turn) queues.set(name, (turn = oneByOne()));
  return turn;
}
