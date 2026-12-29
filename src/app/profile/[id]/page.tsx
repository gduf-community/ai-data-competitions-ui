import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";

import { ContactButton } from "@/components/messaging/contact-button";
import { ProfileAwardsSection, PublicProfileContent } from "@/components/profile/hall-of-fame-milestone-list";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getSiteTeam } from "@/lib/data/site-team";
import { getPublicProfile } from "@/lib/data/profiles";
import { listAwardsForUser } from "@/lib/data/honors";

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
  const profile = id.startsWith("site-") ? null : await getPublicProfile(id);

  if (!profile) {
    const member = (await getSiteTeam()).find(item => item.id === id || "site-" + item.key === id);
    if (!member) notFound();
    return (
      <div className="space-y-8">
        <Button asChild variant="ghost">
          <Link href="/team"><ArrowLeft />返回网站团队</Link>
        </Button>
        <Card>
          <CardContent className="flex flex-wrap items-start gap-6">
            <span className="grid size-20 place-items-center rounded-2xl bg-secondary text-3xl font-bold text-secondary-foreground" aria-hidden="true">
              {member.name.charAt(0)}
            </span>
            <div className="min-w-0 flex-1 basis-52 space-y-3">
              <h1 className="text-2xl font-bold">{member.name}</h1>
              <p className="text-sm text-muted-foreground">网站团队 · {member.role ?? member.title}</p>
              {member.bio && <p className="leading-7">{member.bio}</p>}
              {member.contactId && <ContactButton source={{ kind: "site", id: member.contactId }} />}
            </div>
          </CardContent>
        </Card>
        {!member.id.startsWith("site-") && (
          <Suspense fallback={<p role="status">正在加载荣誉展示…</p>}>
            <ProfileAwards userId={member.id} />
          </Suspense>
        )}
      </div>
    );
  }

  return (
    <PublicProfileContent profile={profile} awardsContent={<Suspense fallback={<p role="status">正在加载荣誉展示…</p>}><ProfileAwards userId={profile.id} /></Suspense>} />
  );
}
