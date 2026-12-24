import { AWARD_LEVEL_TEXT_MAX_LENGTH } from "@/lib/contracts/profiles";

// Match the API's single-line sanitizer for counting only. Keep the original input intact.
export const awardLevelTextRule = {
  max: AWARD_LEVEL_TEXT_MAX_LENGTH,
  measure: (value: string) => value
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200D\uFEFF]/g, "")
    .replace(/\s+/g, " ").trim().length,
};
