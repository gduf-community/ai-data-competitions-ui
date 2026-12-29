import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { cn } from "../src/lib/utils";

const source = (path: string) => readFileSync(path, "utf8");

test("mobile navbar keeps account actions in the sheet and names the menu trigger", () => {
  const navbar = source("src/components/marketing/new-navbar.tsx");
  assert.match(navbar, /aria-label="打开导航菜单"/);
  assert.match(navbar, /hidden items-center gap-1\.5 lg:flex/);
  assert.match(navbar, /size-10 rounded-full lg:hidden/);
  assert.match(navbar, /aria-current=\{active \? "page" : undefined\}/);
  assert.match(navbar, /onClick=\{\(\) => setMobileMenuOpen\(false\)\}/);
  assert.match(navbar, /safe-nav-top/);
  assert.match(navbar, /overflow-y-auto/);
  assert.match(navbar, /safe-area-inset-bottom/);
});

test("mobile notification popover is bounded by the viewport", () => {
  const bell = source("src/components/notifications/notification-bell.tsx");
  assert.match(bell, /w-\[calc\(100vw-2rem\)\] max-w-80/);
});

test("personal-center tabs scroll locally and keep the active tab visible", () => {
  const sidebar = source("src/components/profile/me-sidebar.tsx");
  assert.match(sidebar, /overflow-x-auto/);
  assert.match(sidebar, /shrink-0/);
  assert.match(sidebar, /aria-label="个人中心导航"/);
  assert.match(sidebar, /aria-current="page"/);
  assert.match(sidebar, /scrollLeft/);
});

test("dialog content keeps short dialogs unchanged and opts long ones into scrolling", () => {
  const dialog = source("src/components/ui/dialog.tsx");
  assert.match(dialog, /scrollable = false/);
  assert.match(dialog, /max-h-\[calc\(100vh-2rem\)\]/);
  assert.match(dialog, /max-h-\[calc\(100dvh-2rem\)\]/);
  assert.match(dialog, /overflow-y-auto/);
  assert.match(dialog, /safe-area-inset-bottom/);
  const scrolling = dialog.match(/scrollable &&\s*"([^"]+)"/)?.[1];
  assert.ok(scrolling);
  const merged = cn(scrolling);
  assert.ok(merged.split(" ").includes("max-h-[calc(100vh-2rem)]"));
  assert.ok(merged.split(" ").includes("supports-[height:100dvh]:max-h-[calc(100dvh-2rem)]"));
  const award = source("src/components/profile/my-award-list.tsx");
  assert.match(award, /<DialogContent scrollable/);
});

test("application form exposes mobile keyboard hints without changing validation", () => {
  const form = source("src/components/competitions/application-form.tsx");
  assert.match(form, /placeholder="202312345"/);
  assert.match(form, /placeholder="13800000000" type="tel" inputMode="tel" autoComplete="tel"/);
  assert.match(form, /placeholder="name@stu\.example\.edu" inputMode="email" autoComplete="email"/);
  assert.match(form, /errors\.advisors\?\.message/);
  assert.match(form, /autoComplete="off"/);
  assert.match(form, /submittingRef/);
  assert.match(form, /15_000/);
  assert.match(form, /提交结果未确认/);
  assert.match(form, /removeTeamMember/);
  assert.match(form, /teamAddButtonRef/);
  assert.ok(form.includes("[&_input]:h-11"));
  assert.ok(form.includes("md:[&_input]:h-9"));
  assert.match(form, /aria-label=\{`删除队员 \$\{index \+ 1\}`\}/);
  assert.ok((form.match(/inputMode="tel"/g) ?? []).length >= 3);
  assert.ok((form.match(/inputMode="email"/g) ?? []).length >= 3);
});

test("application page exposes a visible return path", () => {
  const page = source("src/app/competitions/[id]/apply/page.tsx");
  assert.match(page, /返回比赛详情/);
  assert.match(page, /min-h-11/);
});

test("my-applications actions wrap and the delete control stays clear of the status badge", () => {
  const page = source("src/app/me/applications/[id]/page.tsx");
  assert.match(page, /flex flex-wrap items-center gap-2/);
  const list = source("src/components/profile/application-list.tsx");
  assert.match(list, /ml-auto flex size-11/);
  assert.match(list, /md:opacity-0/);
  assert.match(list, /deleteButtonRefs/);
  assert.match(list, /requestAnimationFrame/);
  assert.match(list, /我的报名列表/);
  assert.match(list, /aria-label=\{`删除报名：/);
  assert.match(list, /window\.confirm/);
});
