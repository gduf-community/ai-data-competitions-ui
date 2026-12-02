"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/i18n/toast";
import { z } from "zod";
import { FormTextField } from "@/components/ui/form";
import { AuthForm, AuthLink, AuthPasswordField, AuthSubmit } from "../../components/auth-form";
import { newPasswordFields, postAuthForm } from "../../components/credentials";

const resetPasswordFormSchema = (usesLegacyLink: boolean) => z
  .object({
    email: z.string().trim().toLowerCase().email("请输入有效邮箱"),
    verificationCode: z.string().trim().refine(
      (code) => usesLegacyLink || /^\d{6}$/.test(code),
      "请输入 6 位邮箱验证码",
    ),
    ...newPasswordFields,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type ResetPasswordFormValues = z.infer<ReturnType<typeof resetPasswordFormSchema>>;

export function ResetPasswordForm1(props: React.ComponentProps<"div">) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitting, setSubmitting] = useState(false);

  const initialEmail = searchParams.get("email")?.trim().toLowerCase() ?? "";
  const legacyToken = searchParams.get("token")?.trim() ?? "";
  const usesLegacyLink = initialEmail.length > 0 && legacyToken.length > 0;

  const form = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordFormSchema(usesLegacyLink)),
    defaultValues: {
      email: initialEmail,
      verificationCode: "",
      password: "",
      confirmPassword: "",
    },
  });

  async function onSubmit(values: ResetPasswordFormValues) {
    setSubmitting(true);
    try {
      const payload = await postAuthForm("/api/auth/reset-password", {
        email: values.email,
        verificationCode: values.verificationCode,
        token: usesLegacyLink ? legacyToken : undefined,
        password: values.password,
        confirmPassword: values.confirmPassword,
      }, "重置密码失败，请稍后再试。");
      toast.success(payload.message ?? "密码已重置，请重新登录。");
      router.push("/sign-in");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "重置密码失败，请稍后再试。";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthForm
      containerProps={props}
      title="重置密码"
      description={usesLegacyLink ? "已从邮件重置链接进入，请直接设置新密码。" : "请输入邮箱验证码并设置新密码。"}
      form={form}
      onSubmit={onSubmit}
      footer={<>
        <AuthLink href="/forgot-password" muted>重新发送验证码</AuthLink>
        <AuthLink href="/sign-in">返回登录</AuthLink>
      </>}
    >
      <FormTextField
        control={form.control} name="email" label="邮箱" type="email" autoComplete="email"
        placeholder="name@college.edu.cn" disabled={usesLegacyLink}
      />
      {!usesLegacyLink && (
        <FormTextField
          control={form.control} name="verificationCode" label="邮箱验证码"
          inputMode="numeric" maxLength={6} placeholder="请输入 6 位验证码"
        />
      )}
      <AuthPasswordField control={form.control} name="password" label="新密码" />
      <AuthPasswordField control={form.control} name="confirmPassword" label="确认新密码" />
      <AuthSubmit submitting={submitting}>{submitting ? "提交中..." : "提交新密码"}</AuthSubmit>
    </AuthForm>
  );
}
