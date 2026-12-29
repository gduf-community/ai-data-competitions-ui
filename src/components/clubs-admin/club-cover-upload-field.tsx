"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "@/lib/i18n/toast";

import { Button } from "@/components/ui/button";
import { LazyFillImage } from "@/components/shared/lazy-fill-image";
import { fetchWithCsrf } from "@/lib/security/csrf-client";
import { EulerBridgeLoader } from "@/components/shared/euler-bridge-loader";

interface ClubCoverUploadFieldProps {
  clubId: string;
  value: string | null;
  onChange: (url: string | null) => void;
  label?: string;
  onUploadingChange?: (uploading: boolean) => void;
  error?: string;
}

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"];

export function ClubCoverUploadField({
  clubId,
  value,
  onChange,
  label = "封面图",
  onUploadingChange,
  error,
}: ClubCoverUploadFieldProps) {
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const requestRef = useRef(0);
  const uploadAbortRef = useRef<AbortController | null>(null);
  useLayoutEffect(() => () => {
    requestRef.current += 1;
    uploadAbortRef.current?.abort();
  }, []);

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error("仅支持 PNG / JPEG / WEBP 格式图片");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error("图片大小不能超过 5MB");
      if (inputRef.current) inputRef.current.value = "";
      return;
    }

    const request = ++requestRef.current;
    uploadAbortRef.current?.abort();
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    onUploadingChange?.(true);
    try {
      const formData = new FormData();
      formData.set("scope", "club");
      formData.set("clubSlug", clubId);
      formData.set("files", file);

      const res = await fetchWithCsrf("/api/uploads", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ message: "上传失败" }));
        throw new Error(err.message);
      }

      const payload = (await res.json()) as {
        files?: Array<{ publicUrl: string }>;
      };
      const uploadedUrl = payload.files?.[0]?.publicUrl;
      if (!uploadedUrl) {
        throw new Error("上传成功但未返回图片地址");
      }

      if (request !== requestRef.current) return;
      onChange(uploadedUrl);
      toast.success("封面图已上传");
    } catch (error) {
      if (request === requestRef.current) toast.error(error instanceof Error ? error.message : "上传失败");
    } finally {
      if (request === requestRef.current) {
        uploadAbortRef.current = null;
        setUploading(false);
        onUploadingChange?.(false);
        if (inputRef.current) inputRef.current.value = "";
      }
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">{label}（必填）</p>
      <p className="text-xs text-muted-foreground">PNG / JPEG / WEBP，最大 5MB。上传完成后才能保存或发布。</p>
      <div className="relative aspect-[16/9] w-full max-w-sm overflow-hidden rounded-lg border border-border bg-muted/30">
        <LazyFillImage src={value} alt={label} fallbackText="暂无封面图" />
        {uploading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40">
            <EulerBridgeLoader size={24} tone="inherit" className="text-white" />
          </div>
        ) : null}
        {value && !uploading ? (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 sm:size-6"
            aria-label="移除封面图"
          >
            <X className="size-3.5" />
          </button>
        ) : null}
      </div>
      <Button
        loading={uploading}
        type="button"
        variant="outline"
        size="sm"
        disabled={uploading}
        id="club-cover-upload"
        className="min-h-11 sm:min-h-8"
        aria-invalid={Boolean(error)}
        aria-describedby={error ? "club-cover-error" : undefined}
        onClick={() => inputRef.current?.click()}
      >
        <ImagePlus className="mr-1 size-3.5" />
        {value ? "更换封面图" : "上传封面图"}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileChange}
      />
      {error ? <p id="club-cover-error" role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}
