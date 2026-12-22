"use client";

import { useRef } from "react";

import { cn } from "~/lib/utils";

/** Text field with line numbers. Its height grows with the content. */
export function CodeEditor({
  label,
  value,
  onChange,
  readOnly,
  placeholder,
  errorLine,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  errorLine?: number;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const lines = Math.max((value || (placeholder ?? "")).split("\n").length, 12);
  return (
    <div
      className={cn(
        "bg-muted focus-within:border-ring focus-within:ring-ring/50 max-h-[65vh] overflow-auto rounded-xl border font-mono text-[0.8125rem] leading-6 focus-within:ring-3",
      )}
    >
      {/* Separate layer: otherwise the maximum height squashes the field, and it scrolls without its numbers. */}
      <div className="flex min-w-full">
        <ol
          aria-hidden
          className="text-muted-foreground bg-muted sticky left-0 z-10 shrink-0 py-3 pr-3 pl-4 text-right select-none"
        >
          {Array.from({ length: lines }, (_, i) => (
            <li
              key={i}
              className={cn(
                errorLine === i + 1 && "text-destructive font-medium",
              )}
            >
              {i + 1}
            </li>
          ))}
        </ol>
        <textarea
          ref={field}
          aria-label={label}
          aria-invalid={errorLine !== undefined}
          value={value}
          readOnly={readOnly}
          placeholder={placeholder}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          wrap="off"
          rows={lines}
          className="placeholder:text-muted-foreground field-sizing-content min-w-0 flex-1 resize-none overflow-hidden bg-transparent py-3 pr-4 outline-none"
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            // Tab indents. Escape releases the focus, otherwise you would be
            // stuck.
            if (e.key === "Escape") return field.current?.blur();
            if (e.key !== "Tab" || e.shiftKey || readOnly) return;
            e.preventDefault();
            document.execCommand("insertText", false, "  ");
          }}
        />
      </div>
    </div>
  );
}
