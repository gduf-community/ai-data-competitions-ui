import type { ZodType } from "zod";
import { invalidateClientSession } from "@/lib/auth/client-session";
import { HttpRequestError, requestDeadline, requestJSON } from "@/lib/http-client";

export function accessLost(error: unknown) {
  return error instanceof HttpRequestError && [401, 403, 404].includes(error.status);
}

export function messageError(error: unknown) {
  return error instanceof HttpRequestError ? error.message : "私信服务暂不可用，请稍后重试。";
}

export async function messageRequest<T>(
  userId: string, path: string, schema: ZodType<T>,
  { signal, json, key }: { signal?: AbortSignal; json?: unknown; key?: string } = {},
): Promise<T> {
  const headers = new Headers({ "x-messaging-user-id": userId });
  if (key) headers.set("Idempotency-Key", key);
  const deadline = requestDeadline(15_000, signal);
  try {
    const result = await requestJSON<unknown>("/api/me/messages/" + path, {
      ...(json === undefined ? {} : { method: "POST", json }), cache: "no-store", headers,
      signal: deadline.signal,
    });
    return schema.parse(result);
  } catch (error) {
    if (!signal?.aborted && error instanceof HttpRequestError &&
        (error.status === 401 || (error.status === 409 && (error.payload as { code?: string })?.code === "ACCOUNT_CHANGED"))) {
      invalidateClientSession();
    }
    throw error;
  } finally {
    deadline.dispose();
  }
}
