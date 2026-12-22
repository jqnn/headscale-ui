"use client";

import { RadioGroup as Radio } from "radix-ui";

import { cn } from "~/lib/utils";

export type Choice<T extends string> = {
  value: T;
  title: string;
  text?: string;
  icon?: React.ReactNode;
};

/** Choice between a few options that should all be visible. */
export function ChoiceCards<T extends string>({
  label,
  value,
  onChange,
  choices,
  disabled,
  className,
}: {
  label: string;
  value: T | undefined;
  onChange: (value: T) => void;
  choices: Choice<T>[];
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Radio.Root
      aria-label={label}
      value={value ?? ""}
      disabled={disabled}
      onValueChange={(next) => onChange(next as T)}
      className={cn("grid grid-cols-2 gap-3 sm:grid-cols-4", className)}
    >
      {choices.map((choice) => (
        <Radio.Item
          key={choice.value}
          value={choice.value}
          className={cn(
            "bg-card rounded-xl border px-3 py-3 text-left outline-none sm:px-4",
            "data-[state=unchecked]:enabled:hover:bg-muted disabled:opacity-60",
            "focus-visible:ring-ring/50 focus-visible:ring-3",
            "data-[state=checked]:border-primary data-[state=checked]:bg-highlight data-[state=checked]:ring-primary data-[state=checked]:ring-1",
          )}
        >
          {choice.icon && (
            <span className="text-primary mb-2 block [&_svg]:size-5">
              {choice.icon}
            </span>
          )}
          <span className="block font-semibold">{choice.title}</span>
          {choice.text && (
            <span className="text-muted-foreground block text-sm">
              {choice.text}
            </span>
          )}
        </Radio.Item>
      ))}
    </Radio.Root>
  );
}
