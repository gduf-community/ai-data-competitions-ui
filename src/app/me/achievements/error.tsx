"use client";

import { useRouter } from "next/navigation";

export default function AchievementsError({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <div role="alert" className="space-y-4 p-6">
      <h2 className="text-xl font-semibold">个人成果暂时无法加载</h2>
      <p>请重试或稍后再查看。</p>
      <button className="min-h-11 rounded-md border px-4" onClick={() => { router.refresh(); reset(); }}>
        重新加载
      </button>
    </div>
  );
}
