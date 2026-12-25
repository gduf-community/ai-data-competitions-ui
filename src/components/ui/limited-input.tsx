"use client";

import { useId, useState, type ComponentProps, type ChangeEvent } from "react";
import { Input } from "./input";
import { Textarea } from "./textarea";

type Rule = { max: number; measure?: (value: string) => number };

export function useLimitedText(rule: Rule, initial = "") {
  const [value, setRaw] = useState(initial);
  const [serverError, setServerError] = useState("");
  const count = rule.measure ? rule.measure(value) : value.length;
  const error = count > rule.max ? `已超出上限，请减少 ${count - rule.max} 个长度单位。` : serverError;

  function setValue(next: string) {
    setRaw(next);
    setServerError("");
  }

  function onChange(event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setValue(event.currentTarget.value);
  }

  return {
    value, setValue, setServerError, invalid: Boolean(error),
    props: { value, onChange, feedback: { count, max: rule.max, error } },
  };
}

type Feedback = ReturnType<typeof useLimitedText>["props"]["feedback"];
type Props<T extends "input" | "textarea"> = Omit<ComponentProps<T>, "maxLength" | "defaultValue" | "value"> & {
  value: string;
  feedback: Feedback;
};

function useFeedback({ count, max, error }: Feedback, describedBy?: string) {
  const id = useId();
  return {
    attrs: {
      "aria-describedby": [describedBy, id].filter(Boolean).join(" "),
      "aria-invalid": Boolean(error),
    },
    hint: (
      <div id={id} className="flex flex-wrap justify-end gap-x-2 text-xs text-muted-foreground">
        <span className="mr-auto text-destructive" aria-live="polite">{error}</span>
        <span>{count} / {max}</span>
      </div>
    ),
  };
}

export function LimitedInput({ feedback, ...props }: Props<"input">) {
  const { attrs, hint } = useFeedback(feedback, props["aria-describedby"]);
  return <><Input {...props} {...attrs} />{hint}</>;
}

export function LimitedTextarea({ feedback, ...props }: Props<"textarea">) {
  const { attrs, hint } = useFeedback(feedback, props["aria-describedby"]);
  return <><Textarea {...props} {...attrs} />{hint}</>;
}
