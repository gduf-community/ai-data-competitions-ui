export type Wire<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export function withPublicationDates<T extends { createdAt: string; updatedAt: string; publishedAt: string | null }>(
  { createdAt, updatedAt, publishedAt, ...rest }: T,
) {
  return {
    ...rest,
    createdAt: new Date(createdAt),
    updatedAt: new Date(updatedAt),
    publishedAt: publishedAt ? new Date(publishedAt) : null,
  };
}
