import { cn } from "@/lib/utils";

interface RichTextContentProps {
  html: string;
  className?: string;
  reading?: boolean;
}

export function RichTextContent({ html, className, reading = false }: RichTextContentProps) {
  if (!html.trim()) {
    return reading ? <p className="editorial-meta">暂无正文。</p> : null;
  }

  return (
    <div
      className={cn(
        reading ? "reading-content" : "prose prose-sm max-w-none text-sm leading-7 text-muted-foreground [&_a]:break-all [&_a]:text-primary [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_ol]:pl-5 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-muted [&_pre]:p-3 [&_ul]:pl-5",
        className,
      )}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
