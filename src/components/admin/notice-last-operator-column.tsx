import { type LegacyColumnDef as ColumnDef } from "@tanstack/react-table/legacy";

import {
  formatNoticeLastOperator,
  type NoticeLastOperator,
} from "@/lib/admin-notice-operator";

export function createNoticeLastOperatorColumn<
  T extends { lastOperator?: NoticeLastOperator | null },
>(): ColumnDef<T> {
  return {
    id: "lastOperator",
    accessorFn: (row) => formatNoticeLastOperator(row.lastOperator),
    header: "操作人",
    cell: ({ row }) => {
      const label = formatNoticeLastOperator(row.original.lastOperator);
      return (
        <span
          className="block text-sm text-foreground xl:max-w-[10rem] xl:truncate"
          title={label}
        >
          {label}
        </span>
      );
    },
  };
}
