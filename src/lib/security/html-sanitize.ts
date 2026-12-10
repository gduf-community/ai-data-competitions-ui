import sanitize from "sanitize-html";

const ALLOWED_RICH_TEXT_TAGS = [
  "p",
  "br",
  "div",
  "span",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "del",
  "ul",
  "ol",
  "li",
  "blockquote",
  "code",
  "pre",
  "a",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "img",
];

const ALLOWED_RICH_TEXT_SCHEMES = ["http", "https", "mailto"];
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_RICH_TEXT_HREF_LENGTH = 2048;
const MAX_RICH_TEXT_TITLE_LENGTH = 200;
const MAX_UPLOAD_STORAGE_KEY_LENGTH = 512;
const RICH_TEXT_IMAGE_STORAGE_KEY_PATTERN =
  /^[a-z0-9_-]+\/(?:(?:public|private)\/)?(?:registration|notice|competition|avatar|experience_cover|award|rich_text|club)\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const TABLE_TAGS = [
  "table",
  "caption",
  "colgroup",
  "col",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
];
const PUBLIC_PORTAL_ASSET_KEY_PATTERN = /^[A-Za-z0-9._-]+\/public\/[A-Za-z0-9._/-]+$/;
const PUBLIC_PORTAL_ASSET_VERSION_PATTERN = /^[a-f0-9]{64}$/i;

export interface RichTextSanitizeOptions {
  /** Allow only API-issued /api/portal/assets URLs (public read fallback). */
  allowPublicAssets?: boolean;
  /** Keep semantic tables; the caller is responsible for a scroll container. */
  allowTables?: boolean;
  /** Keep visible text of invalid/relative links as a span (read-only fallback). */
  preserveInvalidLinkText?: boolean;
}

function safeDecodeURIComponent(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function normalizeRichTextHrefInput(value: string) {
  let current = value.trim();
  for (let i = 0; i < 2; i += 1) {
    const decoded = safeDecodeURIComponent(current);
    if (decoded === current) break;
    current = decoded;
  }
  return current;
}

function sanitizeRichTextTitle(raw: string | undefined) {
  if (!raw) return undefined;
  const normalized = raw
    .trim()
    .replace(/[\u0000-\u001F\u007F-\u009F]/g, "");
  if (!normalized) return undefined;
  return normalized.slice(0, MAX_RICH_TEXT_TITLE_LENGTH);
}

export function sanitizeRichTextHtml(
  raw: string,
  options: RichTextSanitizeOptions = {},
) {
  const normalized = raw.trim();
  if (!normalized) return "";

  return sanitize(normalized, {
    allowedTags: options.allowTables
      ? [...ALLOWED_RICH_TEXT_TAGS, ...TABLE_TAGS]
      : ALLOWED_RICH_TEXT_TAGS,
    allowedAttributes: {
      a: ["href", "title"],
      img: ["src", "alt", "width", "height"],
      ...(options.allowTables
        ? {
            table: ["summary"],
            th: ["colspan", "rowspan", "scope"],
            td: ["colspan", "rowspan"],
            col: ["span"],
            colgroup: ["span"],
          }
        : {}),
    },
    allowedSchemes: ALLOWED_RICH_TEXT_SCHEMES,
    allowedSchemesAppliedToAttributes: ["href", "src"],
    allowProtocolRelative: false,
    enforceHtmlBoundary: true,
    disallowedTagsMode: "discard",
    nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe"],
    exclusiveFilter(frame) {
      if (
        !options.preserveInvalidLinkText &&
        frame.tag === "a" &&
        !frame.attribs.href
      ) {
        return true;
      }
      if (frame.tag === "img" && !frame.attribs.src) return true;
      return false;
    },
    transformTags: {
      a(tagName, attribs) {
        const href = sanitizeRichTextHref(attribs.href ?? "");
        const title = sanitizeRichTextTitle(attribs.title);
        if (!href) {
          if (!options.preserveInvalidLinkText) {
            return {
              tagName,
              attribs: {
                ...(title ? { title } : {}),
                target: "_blank",
                rel: "noopener noreferrer nofollow",
              },
            };
          }
          // Keep the visible text when the URL is relative or unsafe; turning
          // the node into a span avoids a fake link without dropping content.
          const attribsWithoutHref: Record<string, string> = {};
          if (title) attribsWithoutHref.title = title;
          return {
            tagName: "span",
            attribs: attribsWithoutHref,
          };
        }
        return {
          tagName,
          attribs: {
            href,
            ...(title ? { title } : {}),
            target: "_blank",
            rel: "noopener noreferrer nofollow",
          },
        };
      },
      img(tagName, attribs) {
        const src = sanitizeRichTextImageSrc(
          attribs.src ?? "",
          options.allowPublicAssets === true,
        );
        const alt = sanitizeRichTextTitle(attribs.alt);
        return {
          tagName,
          attribs: {
            ...(src ? { src } : {}),
            ...(alt ? { alt } : {}),
          },
        };
      },
    },
  });
}

function sanitizePublicPortalAssetSrc(normalizedInput: string): string | null {
  try {
    const parsed = new URL(normalizedInput, "https://rich-text.invalid");
    if (
      parsed.origin !== "https://rich-text.invalid" ||
      parsed.pathname !== "/api/portal/assets" ||
      parsed.hash
    ) {
      return null;
    }

    const entries = [...parsed.searchParams.entries()];
    if (entries.map(([name]) => name).sort().join(",") !== "key,version") {
      return null;
    }

    const storageKey = parsed.searchParams.get("key") ?? "";
    const version = parsed.searchParams.get("version") ?? "";
    if (
      !storageKey ||
      storageKey.length > MAX_UPLOAD_STORAGE_KEY_LENGTH ||
      !PUBLIC_PORTAL_ASSET_KEY_PATTERN.test(storageKey) ||
      storageKey.includes("..") ||
      storageKey.includes("//") ||
      storageKey.split("/").some((segment) => segment === "." || segment === "..") ||
      !PUBLIC_PORTAL_ASSET_VERSION_PATTERN.test(version)
    ) {
      return null;
    }

    return `/api/portal/assets?key=${encodeURIComponent(storageKey)}&version=${version.toLowerCase()}`;
  } catch {
    return null;
  }
}

export function sanitizeRichTextImageSrc(
  raw: string,
  allowPublicAssets = false,
) {
  const normalizedInput = normalizeRichTextHrefInput(raw);
  if (
    normalizedInput.length > MAX_RICH_TEXT_HREF_LENGTH ||
    CONTROL_CHAR_PATTERN.test(normalizedInput)
  ) {
    return null;
  }

  if (allowPublicAssets && normalizedInput.startsWith("/api/portal/assets?")) {
    return sanitizePublicPortalAssetSrc(normalizedInput);
  }

  if (!normalizedInput.startsWith("/api/uploads?")) {
    return null;
  }

  try {
    const parsed = new URL(normalizedInput, "https://rich-text.invalid");
    const queryEntries = [...parsed.searchParams.entries()];
    if (
      parsed.origin !== "https://rich-text.invalid" ||
      parsed.pathname !== "/api/uploads" ||
      parsed.hash ||
      queryEntries.length !== 1 ||
      queryEntries[0]?.[0] !== "key"
    ) {
      return null;
    }

    const storageKey = queryEntries[0]?.[1] ?? "";
    if (
      !storageKey ||
      storageKey.length > MAX_UPLOAD_STORAGE_KEY_LENGTH ||
      !RICH_TEXT_IMAGE_STORAGE_KEY_PATTERN.test(storageKey)
    ) {
      return null;
    }

    return `/api/uploads?key=${encodeURIComponent(storageKey)}`;
  } catch {
    return null;
  }
}

export function sanitizeRichTextHref(raw: string) {
  const normalizedInput = normalizeRichTextHrefInput(raw);
  if (
    !normalizedInput ||
    normalizedInput.length > MAX_RICH_TEXT_HREF_LENGTH ||
    CONTROL_CHAR_PATTERN.test(normalizedInput)
  ) {
    return null;
  }

  try {
    const parsed = new URL(normalizedInput);
    const protocol = parsed.protocol.replace(":", "").toLowerCase();
    if (!ALLOWED_RICH_TEXT_SCHEMES.includes(protocol)) {
      return null;
    }

    if (parsed.username || parsed.password) {
      return null;
    }

    if (protocol === "mailto") {
      const address = decodeURIComponent(parsed.pathname).trim().toLowerCase();
      if (!address || !SIMPLE_EMAIL_PATTERN.test(address)) {
        return null;
      }
      if (parsed.search || parsed.hash) {
        return null;
      }
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractPlainTextFromHtml(raw: string) {
  return raw
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
