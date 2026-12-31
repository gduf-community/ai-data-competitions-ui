"use client";

import { useEffect, useRef, useState } from "react";
import { type PaginationState } from "@tanstack/react-table";
import { type LegacyColumnDef as ColumnDef } from "@tanstack/react-table/legacy";

import { AdminDataTable, focusEditorTitle, renderCompactRecord } from "@/components/admin/admin-data-table";
import { ContactButton } from "@/components/messaging/contact-button";
import { PageHeader } from "@/components/shared/page-header";
import { LoadingStatus } from "@/components/shared/euler-bridge-loader";
import { confirmI18n, useI18nText } from "@/lib/i18n/client";
import { toast } from "@/lib/i18n/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  NativeSelect,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  assignableUserRoles,
  getRoleColorClass,
  getRoleLabel,
  type AssignableUserRole,
} from "@/lib/auth/role-utils";
import type { UserRole } from "@/lib/types";
import { clubsData } from "@/lib/data/clubs";
import { usePortalSession } from "@/contexts/portal-session";
import { invalidateClientSession } from "@/lib/auth/client-session";
import { HttpRequestError, requestJSON } from "@/lib/http-client";

type UserStatus = "active" | "pending_verification" | "disabled";

interface CompetitionOption {
  id: string;
  title: string;
}

interface AdminRoleAssignmentRecord {
  id: string;
  role: UserRole;
  scopeType: "global" | "competition" | "club";
  clubSlug?: string | null;
  competitionId: string | null;
  competitionTitle: string | null;
  expiresAt: string | null;
}

interface AdminUserRecord {
  id: string;
  name: string;
  studentNo: string | null;
  college: string;
  status: UserStatus;
  primaryRole: UserRole;
  canReplaceRoles?: boolean;
  roleAssignments: AdminRoleAssignmentRecord[];
}

interface PagePermissions {
  canManageRoles: boolean;
  canDeleteUsers: boolean;
  canSearchExactEmail: boolean;
}

const profileFields = [
  ["name", "姓名", 100], ["nickname", "昵称", 100], ["studentNo", "学号", 9],
  ["college", "学院", 120], ["major", "专业", 120], ["grade", "年级", 64],
  ["className", "班级", 120], ["phone", "手机号", 64], ["birthday", "生日", 10],
] as const;

type BasicProfile = Record<typeof profileFields[number][0], string> & { gender: "male" | "female" | "other" | null };

interface EditFormState {
  profile: BasicProfile;
  status: UserStatus;
  roles: AssignableUserRole[];
  competitionIds: string[];
}

const statusLabel: Record<UserStatus, string> = {
  active: "正常",
  pending_verification: "待验证",
  disabled: "已禁用",
};

const defaultEditFormState: EditFormState = {
  profile: { name: "", nickname: "", studentNo: "", college: "", major: "", grade: "", className: "", phone: "", birthday: "", gender: null },
  status: "active",
  roles: ["student_user"],
  competitionIds: [],
};

const roleCatalog = assignableUserRoles.map((role) => ({
  role,
  label: getRoleLabel(role),
  colorClass: getRoleColorClass(role),
}));

function formatExpiryLabel(value: string | null) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

export default function AdminUsersPage() {
  const { user, status } = usePortalSession();
  const identity = user && JSON.stringify([user.id, user.capabilities?.canManageUserRoles, user.roles]);
  const [owner, setOwner] = useState(identity);
  // Preserve edits across a focus refresh only if the account and its permissions stay the same.
  if (identity && owner !== identity) setOwner(identity);
  if (status === "error") return <p role="alert">暂时无法确认登录账号，请刷新后重试。</p>;
  if (status === "ready" && !user?.capabilities?.canReadUserManagement) {
    return <p role="alert">{user ? "无权访问用户管理。" : "请重新登录。"}</p>;
  }
  return <UserManagement key={owner} active={status === "ready"} />;
}

function UserManagement({ active }: { active: boolean }) {
  const { tt } = useI18nText();
  const [page, setPage] = useState<{
    users: AdminUserRecord[];
    competitions: CompetitionOption[];
    permissions: PagePermissions;
    total: number;
  }>();
  const { users = [], competitions = [], total = 0 } = page ?? {};
  const permissions = page?.permissions ?? { canManageRoles: false, canDeleteUsers: false, canSearchExactEmail: false };
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [initialForm, setInitialForm] = useState<EditFormState>(defaultEditFormState);
  const [formState, setFormState] = useState<EditFormState>(defaultEditFormState);
  const [keyword, setKeyword] = useState("");
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 20 });
  const [revision, setRevision] = useState(0);
  const recheckingAccess = useRef(false);

  const roleCatalogMap = new Map(roleCatalog.map((item) => [item.role, item]));

  function reloadUsers() {
    setLoading(true);
    setRevision(value => value + 1);
  }

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      const params = new URLSearchParams({ page: String(pagination.pageIndex + 1), pageSize: String(pagination.pageSize) });
      if (keyword.trim()) params.set("keyword", keyword.trim());
      try {
        const payload = await requestJSON<typeof page>(`/api/admin/users?${params}`, { cache: "no-store", signal: controller.signal });
        if (controller.signal.aborted) return;
        recheckingAccess.current = false;
        setPage(payload);
      } catch (error) {
        if (controller.signal.aborted) return;
        setPage(undefined);
        setEditingUserId(null);
        // The list also uses 403 for expired sessions. Recheck once per denial.
        if (error instanceof HttpRequestError && [401, 403].includes(error.status) && !recheckingAccess.current) {
          recheckingAccess.current = true;
          invalidateClientSession();
        }
        toast.error(error instanceof Error ? error.message : "加载用户数据失败");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 150);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [active, keyword, pagination.pageIndex, pagination.pageSize, revision]);

  if (!active) return <LoadingStatus>正在确认登录账号…</LoadingStatus>;

  function reportRequestError(error: unknown, fallback: string) {
    if (error instanceof HttpRequestError && [401, 403].includes(error.status)) {
      setPage(undefined);
      cancelEdit();
      invalidateClientSession();
    }
    toast.error(error instanceof Error ? error.message : fallback);
  }

  async function startEdit(user: AdminUserRecord) {
    if (!permissions.canManageRoles || submitting || loadingProfile) return;

    const competitionIds = user.roleAssignments
      .filter(
        (item) =>
          item.role === "competition_admin" &&
          item.scopeType === "competition" &&
          item.competitionId,
      )
      .map((item) => item.competitionId!)
      .filter((id, index, arr) => arr.indexOf(id) === index);

    const roles = Array.from(
      new Set(
        user.roleAssignments.filter(item => item.scopeType !== "club").map(
          (item) =>
            (item.role === "content_editor" ? "business_admin" : item.role) as AssignableUserRole,
        ),
      ),
    );

    cancelEdit();
    setLoadingProfile(true);
    try {
      const payload = await requestJSON<{ profile: BasicProfile }>(`/api/admin/users/${user.id}`, { cache: "no-store" });
      if (!payload.profile) throw new Error("读取用户资料失败");
      const initial: EditFormState = {
        profile: payload.profile, status: user.status,
        roles: roles.length > 0 ? roles : ["student_user"], competitionIds,
      };
      setEditingUserId(user.id);
      setInitialForm(initial);
      setFormState(initial);
    } catch (error) {
      reportRequestError(error, "读取用户资料失败");
    } finally {
      setLoadingProfile(false);
    }
  }

  function cancelEdit() {
    setEditingUserId(null);
    setInitialForm(defaultEditFormState);
    setFormState(defaultEditFormState);
  }

  function toggleRole(role: AssignableUserRole, checked: boolean) {
    setFormState((prev) => {
      const nextRoles = checked
        ? Array.from(new Set([...prev.roles, role]))
        : prev.roles.filter((item) => item !== role);

      return {
        ...prev,
        roles: nextRoles.length > 0 ? nextRoles : ["student_user"],
        competitionIds:
          checked || role !== "competition_admin" ? prev.competitionIds : [],
      };
    });
  }

  const isTeacher = formState.roles.includes("teacher_user");
  const editingUser = users.find(user => user.id === editingUserId);
  const fixedRoles = isTeacher || editingUser?.canReplaceRoles === false;
  const profileChanges = Object.entries(formState.profile)
    .filter(([field, value]) => value !== initialForm.profile[field as keyof BasicProfile]);
  const rolesChanged = formState.roles.length !== initialForm.roles.length ||
    formState.roles.some(role => !initialForm.roles.includes(role)) ||
    formState.competitionIds.length !== initialForm.competitionIds.length ||
    formState.competitionIds.some(id => !initialForm.competitionIds.includes(id));
  const statusChanged = formState.status !== initialForm.status;
  const hasChanges = rolesChanged || statusChanged || profileChanges.length > 0;

  async function submitEdit() {
    if (!editingUserId || !permissions.canManageRoles || submitting || !hasChanges) return;
    if (!formState.profile.name.trim()) {
      toast.error("姓名不能为空");
      return;
    }
    const { studentNo } = formState.profile;
    if (studentNo !== initialForm.profile.studentNo && studentNo && !/^[A-Za-z0-9]{9}$/.test(studentNo)) {
      toast.error("学号须为恰好9位字母或数字");
      return;
    }

    if (formState.roles.includes("competition_admin") && formState.competitionIds.length === 0) {
      toast.error("比赛管理员必须至少指定一个比赛作用域");
      return;
    }

    setSubmitting(true);
    try {
      const roleAssignments: Array<{
        role: AssignableUserRole;
        competitionId: string | null;
      }> = [];

      for (const role of formState.roles) {
        if (role === "competition_admin") {
          for (const cid of formState.competitionIds) {
            roleAssignments.push({ role, competitionId: cid });
          }
        } else {
          roleAssignments.push({ role, competitionId: null });
        }
      }

      await requestJSON(`/api/admin/users/${editingUserId}`, {
        method: "PATCH",
        json: {
          profile: profileChanges.length ? Object.fromEntries(profileChanges) : undefined,
          status: statusChanged ? formState.status : undefined,
          roleAssignments: rolesChanged ? roleAssignments : undefined,
        },
      });

      toast.success("用户信息已更新");
      cancelEdit();
      reloadUsers();
    } catch (error) {
      reportRequestError(error, "更新用户失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function changeClubAssignment(clubSlug: string, grant: AdminRoleAssignmentRecord | undefined) {
    if (!editingUserId || submitting || !permissions.canManageRoles) return;
    setSubmitting(true);
    try {
      await requestJSON(`/api/admin/users/${editingUserId}`, {
        method: "PATCH",
        json: { clubAssignment: { clubSlug, action: grant ? "revoke" : "grant", expectedAssignmentId: grant?.id ?? null } },
      });
      reloadUsers();
      toast.success("社团授权已更新");
    } catch (error) { reportRequestError(error, "社团授权更新失败"); }
    finally { setSubmitting(false); }
  }

  async function deleteUser(user: AdminUserRecord) {
    if (!permissions.canDeleteUsers) {
      return;
    }

    const confirmed = confirmI18n(
      `确定删除用户“${user.name}”吗？这会清理该用户的报名、会话、日志和个人资料数据，且不可恢复。`,
    );
    if (!confirmed) {
      return;
    }

    setSubmitting(true);
    try {
      const payload = await requestJSON<{ message?: string }>(`/api/admin/users/${user.id}`, {
        method: "DELETE",
      });

      if (editingUserId === user.id) {
        cancelEdit();
      }

      toast.success(payload.message ?? "用户已删除");
      reloadUsers();
    } catch (error) {
      reportRequestError(error, "删除用户失败");
    } finally {
      setSubmitting(false);
    }
  }

  const columns: ColumnDef<AdminUserRecord>[] = [
    {
      accessorKey: "name",
      header: "用户",
      cell: ({ row }) => (
        <div className="space-y-1">
          <div className="font-medium">{row.original.name}</div>
          {row.original.studentNo && <div className="text-xs text-muted-foreground">{row.original.studentNo}</div>}
        </div>
      ),
    },
    {
      id: "roles",
      header: "权限组",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-2">
          {row.original.roleAssignments.map((item) => {
            const roleKey =
              (item.role === "content_editor" ? "business_admin" : item.role) as AssignableUserRole;
            const catalog = roleCatalogMap.get(roleKey);
            const expiryLabel = formatExpiryLabel(item.expiresAt);

            return (
              <Badge
                key={`${row.original.id}-${item.id}`}
                variant="outline"
                className={catalog?.colorClass}
              >
                {catalog?.label ?? roleKey}
                {expiryLabel ? ` · 到期 ${expiryLabel}` : ""}
              </Badge>
            );
          })}
        </div>
      ),
    },
    {
      accessorKey: "college",
      header: "院系",
    },
    {
      accessorKey: "status",
      header: "账号状态",
      cell: ({ row }) => <Badge variant="outline">{statusLabel[row.original.status]}</Badge>,
    },
    {
      id: "scope",
      header: "比赛作用域",
      cell: ({ row }) => {
        const scoped = row.original.roleAssignments
          .filter((item) => item.scopeType === "competition")
          .map((item) => item.competitionTitle ?? item.competitionId ?? "-");
        return scoped.length > 0 ? scoped.join("、") : "全局";
      },
    },
    {
      id: "actions",
      header: "操作",
      cell: ({ row }) => (
        <div className="flex flex-wrap gap-2">
          {row.original.status === "active" && <ContactButton source={{ kind: "admin", id: row.original.id }} />}
          {permissions.canManageRoles ? (
            <Button variant="outline" size="sm" disabled={loadingProfile || submitting} onClick={() => void startEdit(row.original)}>
              编辑
            </Button>
          ) : null}
          {permissions.canDeleteUsers ? (
            <Button
              variant="outline"
              size="sm"
              className="border-rose-200 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              onClick={() => void deleteUser(row.original)}
              disabled={submitting}
            >
              删除
            </Button>
          ) : null}
          {!permissions.canManageRoles && !permissions.canDeleteUsers ? (
            <span className="text-xs text-muted-foreground">只读</span>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="px-4 lg:px-6">
      <div className="space-y-8">
        <PageHeader
          eyebrow="用户管理"
          title="用户与权限组"
        />
        {submitting ? <LoadingStatus>正在更新用户…</LoadingStatus> : null}

        {loadingProfile ? <LoadingStatus>正在读取用户资料…</LoadingStatus> : null}

        {editingUserId && permissions.canManageRoles ? (
          <Card className="border-border/70">
            <CardHeader>
              <CardTitle key={editingUserId} ref={focusEditorTitle} tabIndex={-1} className="scroll-mt-24" role="heading" aria-level={2}>
                编辑用户 · {initialForm.profile.name}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3" disabled={submitting}>
                <legend className="mb-3 text-sm font-medium">个人基本资料</legend>
                {profileFields.map(([field, label, maxLength]) => (
                  <div key={field} className="min-w-0 space-y-2">
                    <Label htmlFor={`profile-${field}`}>{label}</Label>
                    <Input
                      id={`profile-${field}`}
                      type={field === "birthday" ? "date" : field === "phone" ? "tel" : "text"}
                      autoComplete="off"
                      required={field === "name"}
                      maxLength={maxLength}
                      value={formState.profile[field]}
                      onChange={event => {
                        const value = event.target.value;
                        setFormState(prev => ({ ...prev, profile: { ...prev.profile, [field]: value } }));
                      }}
                    />
                  </div>
                ))}
                <div className="space-y-2">
                  <Label htmlFor="profile-gender">性别</Label>
                  <NativeSelect id="profile-gender" value={formState.profile.gender ?? ""} onChange={event => {
                    const gender = (event.target.value || null) as BasicProfile["gender"];
                    setFormState(prev => ({ ...prev, profile: { ...prev.profile, gender } }));
                  }}>
                    <option value="">未填写</option>
                    <option value="male">男</option>
                    <option value="female">女</option>
                    <option value="other">其他</option>
                  </NativeSelect>
                </div>
              </fieldset>
              {!isTeacher && <div className="space-y-2">
                <Label>社团授权（单独保存，不改变平台或比赛权限）</Label>
                <div className="grid gap-2 md:grid-cols-2">
                  {clubsData.map(club => {
                    const grant = editingUser?.roleAssignments.find(item => item.scopeType === "club" && item.clubSlug === club.id);
                    return <label key={club.id} className="flex items-center gap-2 rounded-lg border p-3 text-sm">
                      <Checkbox checked={Boolean(grant)} disabled={submitting} onCheckedChange={() => void changeClubAssignment(club.id, grant)} />
                      {club.name}{grant?.expiresAt ? `（到期 ${new Date(grant.expiresAt).toLocaleString()}）` : ""}
                    </label>;
                  })}
                </div>
              </div>}
              <div className="grid gap-4 md:grid-cols-3">
                <div className="space-y-2">
                  <Label>账号状态</Label>
                  <Select
                    value={formState.status}
                    onValueChange={(value) =>
                      setFormState((prev) => ({ ...prev, status: value as UserStatus }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">正常</SelectItem>
                      <SelectItem value="pending_verification">待验证</SelectItem>
                      <SelectItem value="disabled">已禁用</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formState.roles.includes("competition_admin") && <div className="min-w-0 space-y-2 md:col-span-2">
                  <Label>比赛作用域（可多选）</Label>
                  <div className="grid max-h-60 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-border/60 p-3 md:grid-cols-2 xl:grid-cols-3">
                    {competitions.length === 0 ? (
                      <p className="col-span-full text-sm text-muted-foreground">暂无比赛数据</p>
                    ) : (
                      competitions.map((item) => {
                        const checked = formState.competitionIds.includes(item.id);
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-sm transition-colors hover:bg-accent/50 ${
                              checked ? "border-primary bg-primary/5" : "border-border/60"
                            }`}
                          >
                            <Checkbox
                              checked={checked}
                              disabled={submitting || fixedRoles}
                              onCheckedChange={(value) => {
                                setFormState((prev) => ({
                                  ...prev,
                                  competitionIds: value
                                    ? [...prev.competitionIds, item.id]
                                    : prev.competitionIds.filter((id) => id !== item.id),
                                }));
                              }}
                            />
                            <span className="min-w-0 leading-tight [overflow-wrap:anywhere]">{item.title}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  {formState.competitionIds.length === 0 ? (
                    <p className="text-xs text-amber-600">请至少选择一个比赛</p>
                  ) : null}
                </div>}
              </div>

              <div className="space-y-3">
                <Label>权限组</Label>
                {fixedRoles && !isTeacher && <p className="text-sm text-muted-foreground">该账号含限定赛事或旧版赋权，仅可单独修改资料和状态。</p>}
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {roleCatalog.map((item) => {
                    const checked = formState.roles.includes(item.role);
                    if (isTeacher && !checked) return null;
                    return (
                      <label
                        key={item.role}
                        className="flex items-center gap-3 rounded-lg border border-border/60 p-3"
                      >
                        <Checkbox
                          checked={checked}
                          disabled={submitting || fixedRoles || item.role === "teacher_user"}
                          onCheckedChange={(value) => toggleRole(item.role, value === true)}
                        />
                        <Badge variant="outline" className={item.colorClass}>{item.label}</Badge>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button loading={submitting} onClick={submitEdit} disabled={submitting || !hasChanges}>
                  {submitting ? "保存中..." : "保存"}
                </Button>
                <Button variant="outline" onClick={cancelEdit} disabled={submitting}>
                  取消
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : null}

        <AdminDataTable loading={loading}
          data={users}
          getRowId={item => item.id}
          tableLabel={tt("用户与权限组")}
          renderCompactRow={renderCompactRecord}
          columns={columns}
          pagination={pagination}
          rowCount={total}
          onPaginationChange={next => { setLoading(true); setPagination(next); }}
          searchPlaceholder={
            permissions.canSearchExactEmail
              ? tt("按姓名、完整邮箱、脱敏邮箱、院系、状态或权限搜索")
              : tt("按姓名、脱敏邮箱、院系、状态或权限搜索")
          }
          searchValue={keyword}
          onSearchChange={(value) => {
            setLoading(true);
            setPagination(page => ({ ...page, pageIndex: 0 }));
            setKeyword(value);
          }}
          emptyLabel={loading ? tt("用户数据加载中...") : tt("暂无用户记录")}
        />
      </div>
    </div>
  );
}
