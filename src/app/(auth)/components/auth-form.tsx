"use client";

import { useState, useSyncExternalStore, type ComponentProps, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { Control, FieldPathByValue, FieldValues, SubmitHandler, UseFormReturn } from "react-hook-form";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export function AuthForm<T extends FieldValues>({
  containerProps: { className, ...containerProps },
  title, description, form, onSubmit, children, footer,
  fieldsClassName = "grid gap-4",
}: {
  containerProps: ComponentProps<"div">;
  title: string;
  description: string;
  form: UseFormReturn<T>;
  onSubmit: SubmitHandler<T>;
  children: ReactNode;
  footer: ReactNode;
  fieldsClassName?: string;
}) {
  // Keep fields disabled until React can intercept credential submission.
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);

  return (
    <div className={cn("flex flex-col gap-6", className)} {...containerProps}>
      <Card>
        <CardHeader className="text-center">
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form method="post" onSubmit={form.handleSubmit(onSubmit)}>
              <div className="grid gap-6">
                <fieldset disabled={!hydrated} className={cn("min-w-0", fieldsClassName)}>{children}</fieldset>
                {!hydrated && (
                  <p role="status" className="text-sm text-muted-foreground">
                    正在加载安全表单，请稍候。如长时间没有响应，请刷新页面并确认已启用 JavaScript。
                  </p>
                )}
                {footer}
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}

export function AuthSubmit({ submitting, children }: { submitting: boolean; children: string }) {
  return (
    <Button type="submit" className="w-full cursor-pointer" loading={submitting} disabled={submitting}>
      {children}
    </Button>
  );
}

export function AuthLink({ href, prompt, children, muted }: {
  href: string;
  prompt?: string;
  children: string;
  muted?: boolean;
}) {
  return (
    <div className="text-center text-sm">
      {prompt && <>{prompt}{" "}</>}
      <a href={href} className={muted ? "text-muted-foreground underline underline-offset-4" : "underline underline-offset-4"}>
        {children}
      </a>
    </div>
  );
}

export function AuthPasswordField<T extends FieldValues>({
  control, name, label, labelLink, autoComplete = "new-password",
}: {
  control: Control<T>;
  name: FieldPathByValue<T, string>;
  label: string;
  labelLink?: ReactNode;
  autoComplete?: "current-password" | "new-password";
}) {
  const [visible, setVisible] = useState(false);
  const fieldLabel = <FormLabel>{label}</FormLabel>;
  return (
    <FormField control={control} name={name} render={({ field }) => (
      <FormItem>
        {labelLink ? <div className="flex items-center">{fieldLabel}{labelLink}</div> : fieldLabel}
        <FormControl>
          <div className="relative">
            <Input type={visible ? "text" : "password"} autoComplete={autoComplete} className="pr-9" {...field} />
            <button
              type="button"
              tabIndex={-1}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              onMouseDown={(event) => {
                event.preventDefault();
                setVisible((current) => !current);
              }}
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </FormControl>
        <FormMessage />
      </FormItem>
    )} />
  );
}
