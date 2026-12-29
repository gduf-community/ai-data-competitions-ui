"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { FormTextField } from "@/components/ui/form";
import { AuthForm, AuthLink, AuthPasswordField, AuthSubmit } from "../../../components/auth-form";
import { newPasswordFields } from "../../../components/credentials";
import { useSignup } from "../../components/use-signup";

const teacherSignupSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("请输入有效邮箱地址"),
    ...newPasswordFields,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "两次输入的密码不一致",
    path: ["confirmPassword"],
  });

type TeacherSignupFormValues = z.infer<typeof teacherSignupSchema>;

export function TeacherSignupForm(props: React.ComponentProps<"div">) {
  const { submitting, register } = useSignup("/api/auth/register/teacher");
  const form = useForm<TeacherSignupFormValues>({
    resolver: zodResolver(teacherSignupSchema),
    defaultValues: {
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  return (
    <AuthForm
      containerProps={props}
      title="教师注册"
      description="教师账号仅可浏览公开内容。学生报名时填写此邮箱即可关联指导老师。"
      form={form}
      onSubmit={({ email, password }) => register({ email, password })}
      footer={<>
        <AuthLink href="/sign-in" prompt="已有账号？">立即登录</AuthLink>
        <AuthLink href="/sign-up" muted>学生注册通道</AuthLink>
      </>}
    >
      <FormTextField control={form.control} name="email" label="邮箱" type="email" placeholder="name@college.edu.cn" autoComplete="email" />
      <AuthPasswordField control={form.control} name="password" label="密码" />
      <AuthPasswordField control={form.control} name="confirmPassword" label="确认密码" />
      <AuthSubmit submitting={submitting}>{submitting ? "注册中..." : "教师注册"}</AuthSubmit>
    </AuthForm>
  );
}
