"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/i18n/toast";
import { z } from "zod";
import { FormTextField } from "@/components/ui/form";
import { AuthForm, AuthLink, AuthSubmit } from "../../components/auth-form";
import { postAuthForm } from "../../components/credentials";

const forgotPasswordFormSchema = z.object({
  email: z.string().trim().toLowerCase().email("请输入有效邮箱"),
});

type ForgotPasswordFormValues = z.infer<typeof forgotPasswordFormSchema>;

export function ForgotPasswordForm1(props: React.ComponentProps<"div">) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordFormSchema),
    defaultValues: {
      email: "",
    },
  });

  async function onSubmit(values: ForgotPasswordFormValues) {
    setSubmitting(true);
    try {
      const payload = await postAuthForm("/api/auth/forgot-password", values, "发送失败，请稍后重试。");
      toast.success(
        payload.message ?? "如果该邮箱已注册，我们已发送重置验证码，请注意查收。",
      );
      router.push(`/reset-password?email=${encodeURIComponent(values.email)}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "发送失败，请稍后重试。";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthForm
      containerProps={props}
      title="找回密码"
      description="输入注册邮箱，我们会发送重置验证码（同一邮箱每日最多 5 次）。"
      form={form}
      onSubmit={onSubmit}
      fieldsClassName="grid gap-6"
      footer={<AuthLink href="/sign-in" prompt="想起密码了？">返回登录</AuthLink>}
    >
      <FormTextField control={form.control} name="email" label="邮箱" type="email" placeholder="name@college.edu.cn" autoComplete="email" />
      <AuthSubmit submitting={submitting}>{submitting ? "发送中..." : "发送重置验证码"}</AuthSubmit>
    </AuthForm>
  );
}
