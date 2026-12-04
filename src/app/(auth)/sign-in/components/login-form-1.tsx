"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { invalidateClientSession } from "@/lib/auth/client-session";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useI18nText } from "@/lib/i18n/client";
import { toast } from "@/lib/i18n/toast";
import { FormTextField } from "@/components/ui/form";
import { AuthForm, AuthLink, AuthPasswordField, AuthSubmit } from "../../components/auth-form";
import { sanitizeCallbackUrl } from "../../components/credentials";

const loginFormSchema = z.object({
  email: z.string().email("请输入有效的邮箱地址"),
  password: z.string().min(8, "密码至少需要8个字符"),
});

type LoginFormValues = z.infer<typeof loginFormSchema>;

export function LoginForm1(props: React.ComponentProps<"div">) {
  const { tt } = useI18nText();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitting, setSubmitting] = useState(false);

  const form = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  async function onSubmit(data: LoginFormValues) {
    setSubmitting(true);
    try {
      const callbackUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"));
      const result = await signIn("credentials", {
        ...data,
        redirect: false,
        callbackUrl,
      });

      if (!result || result.error) {
        toast.error("邮箱或密码错误");
        return;
      }

      toast.success("登录成功");
      invalidateClientSession();
      router.push(callbackUrl);
      router.refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "登录失败";
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthForm
      containerProps={props}
      title={tt("登录")}
      description={tt("使用您的账号访问竞赛申报和管理平台")}
      form={form}
      onSubmit={onSubmit}
      footer={<AuthLink href="/sign-up" prompt={tt("还没有账号？")}>{tt("立即注册")}</AuthLink>}
    >
      <FormTextField control={form.control} name="email" label={tt("邮箱")} type="email" placeholder="name@college.edu.cn" autoComplete="email" />
      <AuthPasswordField
        control={form.control} name="password" label={tt("密码")} autoComplete="current-password"
        labelLink={<a href="/forgot-password" className="ml-auto text-sm underline-offset-4 hover:underline">{tt("忘记密码？")}</a>}
      />
      <AuthSubmit submitting={submitting}>{submitting ? tt("登录中...") : tt("登录")}</AuthSubmit>
    </AuthForm>
  );
}
