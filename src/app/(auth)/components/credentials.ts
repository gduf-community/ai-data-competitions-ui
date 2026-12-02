import { z } from "zod";

export const newPasswordFields = {
  password: z.string()
    .min(8, "密码至少需要 8 位")
    .regex(/[A-Za-z]/, "密码需包含字母")
    .regex(/\d/, "密码需包含数字"),
  confirmPassword: z.string().min(8, "请再次输入密码"),
};

export function sanitizeCallbackUrl(raw: string | null): string {
  if (!raw) return "/";
  try {
    const url = new URL(raw, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search + url.hash : "/";
  } catch {
    return "/";
  }
}

export async function postAuthForm(endpoint: string, payload: object, failureMessage: string) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const result: { message?: string } = await response.json();
  if (!response.ok) throw new Error(result.message ?? failureMessage);
  return result;
}
