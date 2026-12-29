import "server-only";
import { z } from "zod";
import { readOptionalAPI } from "@/lib/web-api";

const roster = [
  {
    key: "li-xuanliang", name: "李炫良",
    title: "创始人",
    role: "全站管理员 · 平台架构师",
    bio: "完成平台全栈开发，主导系统架构设计、前后端实现、数据库建模、安全防护与性能优化，推动平台技术方向与持续迭代。",
    email: "19210109091@163.com",
    college: "量化投资工作室",
  },
  {
    key: "xu-pengcheng", name: "徐鹏程老师",
    title: "创始人",
    role: "比赛总管理员",
    bio: "负责学院所有比赛的统筹管理，包括报名审核、训练营组织、赛事资料维护、通知发布和进度协调。",
    email: "topoxu@gduf.edu.cn",
    college: "大数据与人工智能学院",
  },
  {
    key: "lin-zhaoman", name: "林昭漫",
    title: "平台共建者",
    role: "内容编辑 · 测试与运维",
    bio: "参与平台全流程建设，负责需求分析、产品测试、内容管理、赛事数据维护与 FAQ 体系搭建，推动平台从开发到上线的完整交付。",
    email: "15807670828@163.com",
    college: "大数据与人工智能学院",
  },
  { key: "liang-zhi", name: "梁至", title: "比赛管理员" },
  { key: "guo-qing", name: "郭庆", title: "比赛管理员" },
  { key: "lv-yi", name: "吕亦", title: "比赛管理员" },
  { key: "wang-weiya", name: "王薇雅", title: "比赛管理员" },
  { key: "luo-runjian", name: "罗润健", title: "比赛管理员" },
  { key: "tang-zihao", name: "唐子皓", title: "安全管理员" },
  { key: "yang-hongpeng", name: "杨鸿鹏", title: "安全管理员" },
  { key: "xu-yao", name: "许瑶", title: "安全管理员" },
];

const directory = z.object({
  members: z.array(z.object({ key: z.string(), userId: z.uuid(), acceptsMessages: z.boolean() })),
});

export async function getSiteTeam() {
  // A missing directory must never turn a name match into an account link.
  const response = await readOptionalAPI<unknown>("/api/profiles/site-team").catch(() => null);
  const bindings = directory.safeParse(response).data?.members ?? [];
  return roster.map(member => {
    const binding = bindings.find(entry => entry.key === member.key);
    return {
      ...member, id: binding?.userId ?? "site-" + member.key,
      contactId: binding?.acceptsMessages ? binding.userId : null,
    };
  });
}
