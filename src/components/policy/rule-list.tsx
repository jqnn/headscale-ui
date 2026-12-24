"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Active,
  type Over,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { cn } from "cn";
import { GripVertical } from "lucide-react";
import { useId, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { moveAt } from "~/lib/policy/model";
import { usePolicy } from "./use-policy";

/** Rules as rows that can be put in a different order by their handle. */
export function RuleList<T>({
  kind,
  text,
  rules,
  editable,
  onOpen,
  children,
}: {
  /** The list in the text that `rules` come from, completely and in order. */
  kind: "acls" | "grants" | "ssh";
  /** The text that `rules` were read from. */
  text: string;
  rules: T[];
  editable: boolean;
  onOpen: (rule: T, index: number) => void;
  children: (rule: T) => React.ReactNode;
}) {
  const { t } = useI18n();
  const { commit } = usePolicy();
  const [moved, setMoved] = useState<{
    text: string;
    from: number;
    to: number;
  } | null>(null);
  // The new order shows right away, until the saved text brings it along.
  if (moved && moved.text !== text) setMoved(null);
  const inText = withKeys(rules);
  const rows = moved ? arrayMove(inText, moved.from, moved.to) : inText;
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const move = async (from: number, to: number) => {
    const next = moveAt(text, [kind], from, to);
    if (next === text) return;
    setMoved({ text, from, to });
    // What went wrong is reported for all changes in one place.
    await commit(next, t("rules.moved")).catch(() => setMoved(null));
  };

  const place = (at: Active | Over | null) =>
    rows.findIndex((row) => row.key === at?.id) + 1;
  const spot = (at: Active | Over) => ({
    n: String(place(at)),
    total: String(rows.length),
  });

  return (
    <DndContext
      id={useId()}
      sensors={sensors}
      collisionDetection={closestCenter}
      // Rows only move up and down.
      modifiers={[({ transform }) => ({ ...transform, x: 0 })]}
      onDragEnd={({ active, over }) => {
        const [from, to] = [place(active), place(over)];
        if (from && to) void move(from - 1, to - 1);
      }}
      accessibility={{
        screenReaderInstructions: { draggable: t("rules.moveHelp") },
        announcements: {
          onDragStart: ({ active }) => t("rules.moveStart", spot(active)),
          onDragOver: ({ over }) =>
            over ? t("rules.moveOver", spot(over)) : undefined,
          onDragEnd: ({ over }) =>
            over ? t("rules.moveEnd", spot(over)) : undefined,
          onDragCancel: () => t("rules.moveCancel"),
        },
      }}
    >
      <SortableContext
        items={rows.map((row) => row.key)}
        strategy={verticalListSortingStrategy}
      >
        <ul className="mt-5 divide-y border-y">
          {rows.map(({ key, rule }, index) => (
            <Row
              key={key}
              id={key}
              number={index + 1}
              movable={editable && rows.length > 1}
              busy={moved !== null}
              editable={editable}
              onOpen={() => onOpen(rule, index)}
            >
              {children(rule)}
            </Row>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

/**
 * Rules have no names, so their content tells them apart. This way a row, and
 * the focus in it, stays with its rule when the places change.
 */
function withKeys<T>(rules: T[]) {
  const seen = new Map<string, number>();
  return rules.map((rule) => {
    // The place of a rule is not part of its content.
    const content = JSON.stringify(rule, (name, value: unknown) =>
      name === "id" || name === "index" ? undefined : value,
    );
    const nth = seen.get(content) ?? 0;
    seen.set(content, nth + 1);
    return { key: `${nth} ${content}`, rule };
  });
}

function Row({
  id,
  number,
  movable,
  busy,
  editable,
  onOpen,
  children,
}: {
  id: string;
  number: number;
  movable: boolean;
  /** Another change is being saved. */
  busy: boolean;
  editable: boolean;
  onOpen: () => void;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled: !movable || busy,
    attributes: { roleDescription: t("rules.moveRole") },
  });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        "flex items-start",
        isDragging &&
          "bg-background relative z-10 -mx-3 rounded-lg px-3 shadow-lg",
      )}
    >
      <button
        type="button"
        disabled={!editable}
        onClick={onOpen}
        className={cn(
          "enabled:hover:bg-muted -ml-3 min-w-0 flex-1 rounded-lg px-3 py-3.5 text-left",
          !movable && "-mr-3",
        )}
      >
        {children}
      </button>
      {movable && (
        <Button
          ref={setActivatorNodeRef}
          type="button"
          variant="ghost"
          size="icon"
          className={cn(
            "text-muted-foreground my-2.5 -mr-3 shrink-0 touch-none",
            isDragging ? "cursor-grabbing" : "cursor-grab",
          )}
          {...attributes}
          {...listeners}
          aria-label={t("rules.move", { n: String(number) })}
        >
          <GripVertical />
        </Button>
      )}
    </li>
  );
}
