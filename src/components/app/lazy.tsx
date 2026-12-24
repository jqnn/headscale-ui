"use client";

import { useEffect, useRef, useState } from "react";

/** Lists up to this length are always complete. */
const SMALL = 200;
/** How much a server or a slow browser shows right away, in rem. */
const FIRST = 100;
/** Rows that appear together. */
const CHUNK = 40;

let observer: IntersectionObserver | undefined;
const waiting = new WeakMap<Element, () => void>();

/** One observer for all: there can be hundreds of parts. */
function whenNear(element: Element, show: () => void) {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const { isIntersecting, target } of entries)
        if (isIntersecting) waiting.get(target)?.();
    },
    { rootMargin: "1200px 0px" },
  );
  const own = observer;
  waiting.set(element, show);
  own.observe(element);
  return () => own.unobserve(element);
}

/**
 * Part of a long page that is only rendered once it comes close to the screen,
 * and then stays. Until then it keeps the space it will need.
 */
function Lazy({
  as: Placeholder,
  height,
  first,
  children,
}: {
  as: "li" | "div";
  height: number;
  /** Visible without scrolling. */
  first: boolean;
  children: () => React.ReactNode;
}) {
  const [shown, setShown] = useState(first);
  const ref = useRef<HTMLLIElement & HTMLDivElement>(null);
  const visible = shown || first;
  useEffect(
    () => (visible ? undefined : whenNear(ref.current!, () => setShown(true))),
    [visible],
  );
  return visible ? (
    children()
  ) : (
    <Placeholder ref={ref} aria-hidden style={{ height: `${height}rem` }} />
  );
}

/**
 * Entries of a long `ul`. All of them would take the browser seconds with
 * thousands of devices, although only a few fit on the screen.
 */
export function LazyRows<T>({
  rows,
  height,
  above = 0,
  small = rows.length <= SMALL,
  children,
}: {
  rows: T[];
  /** Of one row, in rem. */
  height: number;
  /** What is above the list, in rem. */
  above?: number;
  small?: boolean;
  children: (row: T) => React.ReactNode;
}) {
  if (small) return rows.map(children);
  return Array.from({ length: Math.ceil(rows.length / CHUNK) }, (_, i) => {
    const part = rows.slice(i * CHUNK, (i + 1) * CHUNK);
    return (
      <Lazy
        key={i}
        as="li"
        height={part.length * height}
        first={above + i * CHUNK * height < FIRST}
      >
        {() => part.map(children)}
      </Lazy>
    );
  });
}

/** Several lists with a heading each, one below the other. */
export function LazyGroups<T extends { id: string }>({
  groups,
  sizeOf,
  heading,
  gap,
  row,
  children,
}: {
  groups: T[];
  /** Number of rows. */
  sizeOf: (group: T) => number;
  /** Heights in rem. */
  heading: number;
  gap: number;
  row: number;
  children: (
    group: T,
    list: { small: boolean; above: number; height: number },
  ) => React.ReactNode;
}) {
  const small = groups.reduce((n, g) => n + sizeOf(g), 0) <= SMALL;
  let top = 0;
  return groups.map((group) => {
    const above = top;
    const height = heading + sizeOf(group) * row;
    top += height + gap;
    return (
      <Lazy
        key={group.id}
        as="div"
        height={height}
        first={small || above < FIRST}
      >
        {() => children(group, { small, above: above + heading, height: row })}
      </Lazy>
    );
  });
}
