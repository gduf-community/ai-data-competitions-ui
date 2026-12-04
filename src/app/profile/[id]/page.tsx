import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProfileAwardsSection, PublicProfileContent } from "@/components/profile/hall-of-fame-milestone-list";
import { getPublicProfile, listAwardsForUser } from "@/lib/web-data";

interface ProfilePageProps {
  params: Promise<{ id: string }>;
}

async function ProfileAwards({ userId }: { userId: string }) {
  const data = await listAwardsForUser(userId, { page: 1, limit: 4 }).catch(() => undefined);
  if (data === undefined) return <p role="status">荣誉展示暂时无法加载，请稍后刷新。</p>;
  return <ProfileAwardsSection userId={userId} data={data} />;
}

export default async function ProfilePage({ params }: ProfilePageProps) {
  const { id } = await params;
  const profile = await getPublicProfile(id);

  if (!profile) {
    notFound();
  }

  return (
    <PublicProfileContent profile={profile} awardsContent={<Suspense fallback={<p role="status">正在加载荣誉展示…</p>}><ProfileAwards userId={profile.id} /></Suspense>} />
  );
}
