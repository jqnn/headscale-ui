/** Work given to it runs in order, never two pieces at the same time. */
export function oneByOne() {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(work: () => Promise<T>): Promise<T> => {
    // If one fails, that is no reason to skip the next.
    const run = last.then(work);
    last = run.catch(() => undefined);
    return run;
  };
}
