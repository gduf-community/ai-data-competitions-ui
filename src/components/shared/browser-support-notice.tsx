"use client";

import { useState, type CSSProperties } from "react";

import {
  getBrowserSupportMessage,
  type BrowserAssessment,
} from "@/lib/browser-support";
import type { AppLocale } from "@/lib/i18n";

const noticeStyle = {
  position: "fixed",
  left: 0,
  right: 0,
  bottom: 0,
  // Keep the notice below the app sidebar (z-10) and dialogs (z-50). The card
  // is also right-aligned with a max width, so it does not cover the left
  // sidebar/user menu on desktop; on mobile it becomes full width.
  zIndex: 9,
  maxWidth: "720px",
  marginLeft: "auto",
  borderTopLeftRadius: "12px",
  borderTopRightRadius: "12px",
  borderTop: "2px solid #b45309",
  background: "#fffbeb",
  color: "#1f2937",
  padding: "8px 16px",
  paddingBottom: "calc(8px + env(safe-area-inset-bottom))",
  boxShadow: "0 -4px 16px rgba(15, 23, 42, 0.18)",
  fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  fontSize: "14px",
  lineHeight: 1.4,
  textAlign: "center",
} satisfies CSSProperties;

const contentStyle = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "baseline",
  justifyContent: "center",
  gap: "4px 12px",
  maxWidth: "960px",
  margin: "0 auto",
} satisfies CSSProperties;

const dismissStyle = {
  position: "absolute",
  top: "2px",
  right: "4px",
  border: 0,
  background: "transparent",
  color: "#1f2937",
  font: "inherit",
  fontSize: "20px",
  lineHeight: 1,
  padding: "4px 6px",
  cursor: "pointer",
} satisfies CSSProperties;

/**
 * Server-rendered compatibility notice. The message is present in the initial
 * HTML and uses inline styles, so it does not depend on hydration or Tailwind.
 * The dismiss button is a small client enhancement; without JavaScript the
 * notice simply remains visible.
 */
export function BrowserSupportNotice({
  assessment,
  locale,
}: {
  assessment: BrowserAssessment;
  locale: AppLocale;
}) {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;
  if (assessment.level !== "degraded" && assessment.level !== "unsupported") {
    return null;
  }

  const message = getBrowserSupportMessage(
    assessment.level,
    locale,
    assessment.embedded,
  );
  const dismissLabel = locale === "en-US" ? "Dismiss" : "关闭提示";

  return (
    <div
      id="browser-support-notice"
      role="region"
      aria-label={message.title}
      data-level={assessment.level}
      style={noticeStyle}
    >
      <div style={contentStyle}>
        <strong style={{ fontWeight: 600 }}>{message.title}</strong>
        <span>{message.body}</span>
      </div>
      <button
        type="button"
        aria-label={dismissLabel}
        title={dismissLabel}
        onClick={() => setDismissed(true)}
        style={dismissStyle}
      >
        ×
      </button>
    </div>
  );
}

