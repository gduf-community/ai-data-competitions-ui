import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn } from "next-auth/react";
import { invalidateClientSession } from "@/lib/auth/client-session";
import { toast } from "@/lib/i18n/toast";
import { postAuthForm, sanitizeCallbackUrl } from "../../components/credentials";

export function useSignup(endpoint: "/api/auth/register" | "/api/auth/register/teacher") {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [submitting, setSubmitting] = useState(false);

  async function register<T extends { email: string; password: string }>(payload: T) {
    setSubmitting(true);
    try {
      await postAuthForm(endpoint, payload, "注册失败");
      const callbackUrl = sanitizeCallbackUrl(searchParams.get("callbackUrl"));
      const login = await signIn("credentials", {
        email: payload.email, password: payload.password, redirect: false, callbackUrl,
      });
      if (!login || login.error) {
        toast.success("注册成功，请登录");
        router.push("/sign-in");
        return;
      }
      toast.success("注册成功，已自动登录");
      invalidateClientSession();
      router.push(login.url ? sanitizeCallbackUrl(login.url) : callbackUrl);
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "注册失败");
    } finally {
      setSubmitting(false);
    }
  }

  return { submitting, register };
}
