"use client";

import { useEffect, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormControl, FormField, FormItem, FormLabel, FormTextField } from "@/components/ui/form";
import { useI18nText } from "@/lib/i18n/client";
import { toast } from "@/lib/i18n/toast";
import { requestSignupCode, SignupCodeError } from "@/lib/signup-code";
import { AuthForm, AuthLink, AuthPasswordField, AuthSubmit } from "../../components/auth-form";
import { newPasswordFields } from "../../components/credentials";
import { useSignup } from "./use-signup";

const signupFormSchema = z
  .object({
    name: z.string().trim().min(2, "请输入姓名"),
    college: z.string().trim().min(2, "请输入学院"),
    className: z.string().trim().min(2, "请输入班级"),
    grade: z.string().trim().min(1, "请输入年级"),
    studentId: z.string().length(9, "学号须为恰好9位字母或数字").regex(/^[A-Za-z0-9]{9}$/, "学号须为恰好9位字母或数字"),
    email: z.string().trim().toLowerCase().email("请输入有效邮箱"),
    verificationCode: z.string().trim().regex(/^\d{6}$/, "请输入 6 位邮箱验证码"),
    ...newPasswordFields,
    terms: z.boolean().refine((value) => value, "请同意平台使用条款"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type SignupFormValues = z.infer<typeof signupFormSchema>;

export function SignupForm1(props: React.ComponentProps<"div">) {
  const { tt } = useI18nText();
  const { submitting, register } = useSignup("/api/auth/register");
  const [sendingCode, setSendingCode] = useState(false);
  const [codeStatus, setCodeStatus] = useState("");
  const codeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { codeRequest.current?.abort(); }, []);
  const [codeCooldownSeconds, setCodeCooldownSeconds] = useState(0);

  const form = useForm<SignupFormValues>({
    resolver: zodResolver(signupFormSchema),
    defaultValues: {
      name: "",
      college: "",
      className: "",
      grade: "",
      studentId: "",
      email: "",
      verificationCode: "",
      password: "",
      confirmPassword: "",
      terms: false,
    },
  });

  useEffect(() => {
    if (codeCooldownSeconds <= 0) {
      return;
    }

    const timer = window.setTimeout(() => {
      setCodeCooldownSeconds((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [codeCooldownSeconds]);

  async function sendVerificationCode() {
    if (codeRequest.current || codeCooldownSeconds > 0) return;
    const controller = new AbortController();
    codeRequest.current = controller;
    setSendingCode(true);
    try {
      if (!await form.trigger("email") || controller.signal.aborted) return;
      setCodeStatus("正在请求发送验证码…");
      await requestSignupCode(form.getValues("email"), () => {
        if (!controller.signal.aborted) setCodeStatus("服务器开始投送");
      }, controller.signal);
      if (controller.signal.aborted) return;
      setCodeStatus("验证码发出");
      toast.success("验证码发出，请查收邮箱");
      setCodeCooldownSeconds(60);
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : "发送验证码失败";
      setCodeStatus(message);
      toast.error(message);
      // A timeout cannot undo a provider send or the server's consumed quota.
      setCodeCooldownSeconds(error instanceof SignupCodeError ? error.retryAfter : 60);
    } finally {
      if (codeRequest.current === controller) {
        codeRequest.current = null;
        if (!controller.signal.aborted) setSendingCode(false);
      }
    }
  }

  async function onSubmit(data: SignupFormValues) {
    await register({
      name: data.name,
      college: data.college,
      className: data.className,
      grade: data.grade,
      studentId: data.studentId,
      email: data.email,
      verificationCode: data.verificationCode,
      password: data.password,
    });
  }

  return (
    <AuthForm
      containerProps={props}
      title={tt("注册账号")}
      description={tt("注册学生账号以提交和跟踪竞赛申报")}
      form={form}
      onSubmit={onSubmit}
      footer={<>
        <AuthLink href="/sign-in" prompt={tt("已有账号？")}>{tt("立即登录")}</AuthLink>
        <AuthLink href="/sign-up/teacher" muted>{tt("教师注册通道")}</AuthLink>
      </>}
    >
      <div className="grid grid-cols-2 gap-3">
        <FormTextField control={form.control} name="name" label={tt("姓名")} placeholder={tt("请输入姓名")} />
        <FormTextField control={form.control} name="studentId" label={tt("学号")} placeholder={tt("请输入学号")} maxLength={12} />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <FormTextField control={form.control} name="college" label={tt("学院")} placeholder={tt("请输入学院")} />
        <FormTextField control={form.control} name="className" label={tt("班级")} placeholder={tt("请输入班级")} />
        <FormTextField control={form.control} name="grade" label={tt("年级")} placeholder={tt("如：2024级")} />
      </div>
      <FormTextField control={form.control} name="email" label={tt("邮箱")} type="email" placeholder="name@college.edu.cn" autoComplete="email" />
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <FormTextField
          control={form.control} name="verificationCode" label={tt("邮箱验证码")}
          inputMode="numeric" placeholder={tt("请输入 6 位验证码")} maxLength={6}
        />
        <Button
          loading={sendingCode} type="button" variant="outline" className="md:self-end"
          onClick={() => void sendVerificationCode()} disabled={sendingCode || codeCooldownSeconds > 0}
        >
          {sendingCode ? tt("确认发送中...") : tt("发送验证码")}
        </Button>
        <span role="status" aria-live="polite" className="text-xs text-muted-foreground">{codeStatus}</span>
        {codeCooldownSeconds > 0 && (
          <p className="md:col-span-2 text-xs text-muted-foreground">
            当前邮箱需等待 {codeCooldownSeconds} 秒后才能重新发送验证码。
          </p>
        )}
      </div>
      <AuthPasswordField control={form.control} name="password" label={tt("密码")} />
      <AuthPasswordField control={form.control} name="confirmPassword" label={tt("确认密码")} />
      <FormField control={form.control} name="terms" render={({ field }) => (
        <FormItem className="flex items-start space-x-2">
          <FormControl>
            <Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-0.5" />
          </FormControl>
          <FormLabel className="text-sm">{tt("我确认提交的信息真实有效，并同意平台使用条款")}</FormLabel>
        </FormItem>
      )} />
      <AuthSubmit submitting={submitting}>{submitting ? tt("注册中...") : tt("注册")}</AuthSubmit>
    </AuthForm>
  );
}
