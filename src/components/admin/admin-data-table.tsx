"use client";

import { Fragment, useState, type ReactNode } from "react";
import { buildPageWindow } from "@/lib/page-window";
import { matchSearchText, parseSearchQuery } from "@/lib/search";
import { cn } from "@/lib/utils";
import {
  flexRender,
  type SortingState,
  type PaginationState,
  type OnChangeFn,
  type RowData,
} from "@tanstack/react-table";
import {
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useLegacyTable as useReactTable,
  type LegacyColumnDef as ColumnDef,
  type LegacyRow as Row,
} from "@tanstack/react-table/legacy";

import { Button } from "@/components/ui/button";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/** 从列表末尾打开上方的编辑表单时，只在标题挂载时定位。 */
export function focusEditorTitle(title: HTMLDivElement | null) {
  if (!title) return;
  title.focus({ preventScroll: true });
  title.scrollIntoView({ block: "start", behavior: "instant" });
}

/** 竞赛、通知和用户列表以首列标识记录，其余字段和操作沿用桌面单元格。 */
export function renderCompactRecord<TData extends RowData>(row: Row<TData>) {
  const [primary, ...fields] = row.getVisibleCells();
  const status = fields.find(cell => cell.column.id === "status");
  const actions = fields.find(cell => cell.column.id === "actions");
  const renderCell = (cell: typeof primary) => flexRender(cell.column.columnDef.cell, cell.getContext());

  return (
    <div className="space-y-3 rounded-sm border bg-card p-4 text-sm [overflow-wrap:anywhere]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">{renderCell(primary)}</div>
        {status && renderCell(status)}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-xs">
        {fields.filter(cell => cell !== status && cell !== actions).map(cell => (
          <Fragment key={cell.id}>
            <dt className="text-muted-foreground">
              {typeof cell.column.columnDef.header === "string" ? cell.column.columnDef.header : cell.column.id}
            </dt>
            <dd className="[&_[data-slot=badge]]:max-w-full [&_[data-slot=badge]]:whitespace-normal">{renderCell(cell)}</dd>
          </Fragment>
        ))}
      </dl>
      {actions && <div className="border-t pt-3 [&_button]:min-h-11">{renderCell(actions)}</div>}
    </div>
  );
}

type AdminDataTableProps<TData extends RowData> = {
  data: TData[];
  columns: ColumnDef<TData>[];
  searchPlaceholder: string;
  emptyLabel?: string;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  pageSize?: number;
  getRowId?: (row: TData) => string;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
  toolbar?: ReactNode;
  /** 可选：行展开。返回 true 时在该行下方渲染 renderExpandedRow 的内容。 */
  isRowExpanded?: (row: TData) => boolean;
  renderExpandedRow?: (row: TData) => ReactNode;
  /** 隐藏内置搜索框（由外部统一的筛选工具条承担搜索）。 */
  hideSearch?: boolean;
  /** cursor 分页：隐藏数字跳页与首尾页，只保留上一页/下一页，由调用方控制。 */
  cursorPaging?: {
    pageNumber: number;
    hasPrev: boolean;
    hasNext: boolean;
    onPrev: () => void;
    onNext: () => void;
  };
  /** 表格的可访问名称，同时用于横滚容器和窄屏摘要列表。 */
  tableLabel?: string;
  /**
   * 窄屏摘要行。传入后小于 xl 的视口只显示摘要列表，桌面仍显示原表格；
   * row 来自同一 TanStack row model（当前排序/过滤/分页之后）。
   */
  renderCompactRow?: (row: Row<TData>) => ReactNode;
} & ({ pagination?: never; rowCount?: never; onPaginationChange?: never }
  | { pagination: PaginationState; rowCount: number; onPaginationChange: OnChangeFn<PaginationState> });

export function AdminDataTable<TData extends RowData>({
  data,
  columns,
  searchPlaceholder,
  emptyLabel = "暂无记录",
  searchValue,
  onSearchChange,
  pageSize = 10,
  getRowId,
  loading = false,
  error,
  onRetry,
  toolbar,
  isRowExpanded,
  renderExpandedRow,
  hideSearch = false,
  cursorPaging,
  tableLabel,
  renderCompactRow,
  pagination,
  rowCount,
  onPaginationChange,
}: AdminDataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [internalGlobalFilter, setInternalGlobalFilter] = useState("");

  const isExternalSearch = typeof onSearchChange === "function";
  const effectiveGlobalFilter = isExternalSearch ? "" : internalGlobalFilter;
  const effectiveSearchValue = isExternalSearch
    ? (searchValue ?? "")
    : internalGlobalFilter;
  let searchError: string | undefined;
  let localQuery = { q: "", mode: "fuzzy" as const, page: 1, pageSize: 20 };
  try { localQuery = { ...parseSearchQuery(new URLSearchParams({ q: effectiveGlobalFilter })), mode: "fuzzy" }; }
  catch (error) { searchError = error instanceof Error ? error.message : "无效搜索内容"; }

  // TanStack Table 当前返回的对象包含不适合 memoize 的内部函数，这里显式保留现状。
  const table = useReactTable({
    data,
    columns,
    state: {
      sorting,
      globalFilter: effectiveGlobalFilter,
      ...(pagination ? { pagination } : {}),
    },
    initialState: {
      pagination: {
        pageIndex: 0,
        pageSize,
      },
    },
    onSortingChange: setSorting,
    ...(pagination ? { onPaginationChange, rowCount, manualPagination: true, manualFiltering: true, manualSorting: true, enableSorting: false } : {}),
    getRowId,
    onGlobalFilterChange: setInternalGlobalFilter,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: (row, columnId) => {
      if (searchError) return false;
      if (!localQuery.q) return true;
      const value = row.getValue(columnId);
      return (typeof value === "string" || typeof value === "number") && matchSearchText(String(value), localQuery) > 0;
    },
  });

  const rows = table.getRowModel().rows;
  const currentPage = table.getState().pagination.pageIndex + 1;
  const pageCount = Math.max(table.getPageCount(), 1);
  const totalRows = pagination ? rowCount : isExternalSearch
    ? data.length
    : table.getFilteredRowModel().rows.length;
  const pageItems = buildPageWindow(currentPage, pageCount, { edgePadding: true });
  const hasCompactRows = typeof renderCompactRow === "function";
  const hideToolbarOnCompact = hasCompactRows && hideSearch && !toolbar;
  const actionColumn = (id: string) => hasCompactRows && id === "actions"
    ? "sticky right-0 z-10 bg-card shadow-[-10px_0_12px_-14px_rgba(0,0,0,0.45)]"
    : undefined;

  return (
    <div className="space-y-4" aria-busy={loading}>
      <div
        className={cn(
          "flex flex-col gap-3 rounded-xl border border-border/60 bg-card p-4 md:flex-row md:items-center md:justify-between",
          hideToolbarOnCompact && "hidden xl:flex",
        )}
      >
        {hideSearch ? null : (
          <Input
            aria-label={searchPlaceholder}
            maxLength={256}
            value={effectiveSearchValue}
            disabled={Boolean(pagination) && !isExternalSearch}
            onChange={(event) => {
              const nextValue = event.target.value;
              if (isExternalSearch) {
                onSearchChange(nextValue);
                return;
              }
              setInternalGlobalFilter(nextValue);
            }}
            placeholder={searchPlaceholder}
            className="min-h-11 md:min-h-9 md:max-w-sm"
          />
        )}
        {toolbar}
        <div role="status" className="text-sm text-muted-foreground">{searchError ?? (loading ? "加载中…" : error ? "加载失败" : `${totalRows} 条结果`)}</div>
      </div>
      {hasCompactRows && tableLabel ? (
        <>
          {hideToolbarOnCompact && !loading && !error && (
            <p role="status" className="hidden text-xs text-muted-foreground sm:block xl:hidden">
              以下为记录摘要，共 {totalRows} 条结果。
            </p>
          )}
          <p className="hidden text-xs text-muted-foreground xl:block">
            表格可在本区域内横向滚动；聚焦表格区域后可用方向键查看右侧列。
          </p>
        </>
      ) : null}
      <div
        className={cn(
          "overflow-hidden rounded-xl border border-border/60",
          hasCompactRows && "hidden xl:block",
        )}
      >
        <Table
          aria-label={tableLabel}
          containerProps={tableLabel
            ? { tabIndex: 0, role: "region", "aria-label": `${tableLabel}（可横向滚动）` }
            : undefined}
        >
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  const meta = header.column.columnDef.meta as { headerClassName?: string } | undefined;
                  return (
                    <TableHead key={header.id} scope="col" className={meta?.headerClassName ?? actionColumn(header.column.id)}>
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {loading || error ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-28 text-center">
                  {loading ? <LoadingStatus size={32}>正在加载…</LoadingStatus> : <div role="alert" className="space-y-2">
                    <p>{error}</p>
                    {onRetry ? <Button variant="outline" size="sm" className="min-h-11 sm:min-h-8" onClick={onRetry}>重试</Button> : null}
                  </div>}
                </TableCell>
              </TableRow>
            ) : rows.length ? (
              rows.map((row) => {
                const expanded = Boolean(isRowExpanded?.(row.original));
                return (
                  <Fragment key={row.id}>
                    <TableRow>
                      {row.getVisibleCells().map((cell) => {
                        const meta = cell.column.columnDef.meta as { cellClassName?: string } | undefined;
                        return (
                          <TableCell key={cell.id} className={meta?.cellClassName ?? actionColumn(cell.column.id)}>
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                    {expanded && renderExpandedRow ? (
                      <TableRow>
                        <TableCell className="bg-muted/30 p-0" colSpan={columns.length}>
                          {renderExpandedRow(row.original)}
                        </TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                );
              })
            ) : (
              <TableRow>
                <TableCell
                  colSpan={columns.length}
                  className="h-28 text-center text-muted-foreground"
                >
                  {emptyLabel}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      {hasCompactRows ? (
        <div className="xl:hidden">
          {loading || error ? (
            <div className="rounded-xl border border-border/60 bg-card p-6 text-center">
              {loading ? <LoadingStatus size={32}>正在加载…</LoadingStatus> : <div role="alert" className="space-y-2">
                <p>{error}</p>
                {onRetry ? <Button variant="outline" size="sm" className="min-h-11 sm:min-h-8" onClick={onRetry}>重试</Button> : null}
              </div>}
            </div>
          ) : rows.length ? (
            <ul
              aria-label={tableLabel ? `${tableLabel}（窄屏摘要）` : "记录摘要"}
              className="space-y-3"
            >
              {rows.map((row) => (
                <li key={row.id}>{renderCompactRow(row)}</li>
              ))}
            </ul>
          ) : (
            <p role="status" className="rounded-xl border border-border/60 bg-card p-8 text-center text-sm text-muted-foreground">
              {emptyLabel}
            </p>
          )}
        </div>
      ) : null}
      {cursorPaging ? (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-card px-3 py-2 [&_button]:min-h-11 [&_button]:min-w-11 sm:[&_button]:min-h-8 sm:[&_button]:min-w-0">
          <Button
            variant="outline"
            size="sm"
            onClick={cursorPaging.onPrev}
            disabled={loading || Boolean(error) || !cursorPaging.hasPrev}
          >
            上一页
          </Button>
          <span className="text-sm text-muted-foreground">第 {cursorPaging.pageNumber} 页</span>
          <Button
            variant="outline"
            size="sm"
            onClick={cursorPaging.onNext}
            disabled={loading || Boolean(error) || !cursorPaging.hasNext}
          >
            下一页
          </Button>
        </div>
      ) : (
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-sm text-muted-foreground">
          第 {currentPage} 页 / 共 {pageCount} 页
        </p>
        <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-11 [&_button]:min-w-11 sm:[&_button]:min-h-8 sm:[&_button]:min-w-0">
          <Button loading={loading}
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            aria-label="上一页"
            disabled={loading || Boolean(error) || !table.getCanPreviousPage()}
          >
            {"<"}
          </Button>
          <Button loading={loading}
            variant="outline"
            size="sm"
            onClick={() => table.setPageIndex(0)}
            aria-label="首页"
            disabled={loading || Boolean(error) || !table.getCanPreviousPage()}
          >
            {"<<"}
          </Button>
          {pageItems.map((item, index) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${index}`}
                className="px-1 text-sm text-muted-foreground"
              >
                ...
              </span>
            ) : (
              <Button loading={loading}
                key={item}
                variant={item === currentPage ? "default" : "outline"}
                size="sm"
                aria-label={`第 ${item} 页`}
                aria-current={item === currentPage ? "page" : undefined}
                onClick={() => table.setPageIndex(item - 1)}
                disabled={loading || Boolean(error)}
              >
                {item}
              </Button>
            ),
          )}
          <Button loading={loading}
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            aria-label="下一页"
            disabled={loading || Boolean(error) || !table.getCanNextPage()}
          >
            {">"}
          </Button>
          <Button loading={loading}
            variant="outline"
            size="sm"
            onClick={() => table.setPageIndex(pageCount - 1)}
            aria-label="末页"
            disabled={loading || Boolean(error) || !table.getCanNextPage()}
          >
            {">>"}
          </Button>
        </div>
      </div>
      )}
    </div>
  );
}
