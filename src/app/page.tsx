import { NewFeatured } from "@/components/marketing/new-featured";
import { NewFooter } from "@/components/marketing/new-footer";
import { HonorShowcase } from "@/components/marketing/honor-showcase";
import { NewHero } from "@/components/marketing/new-hero";
import { NewNavbar } from "@/components/marketing/new-navbar";
import { getHomepagePortalData } from "@/lib/data/portal";

export default async function HomePage() {
  const homepageData = await getHomepagePortalData();
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());

  return (
    <div className="relative min-h-screen bg-background">
      <NewNavbar />
      <main>
        <NewHero today={today} />
        <div className="editorial mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-14">
          <NewFeatured competitions={homepageData.featuredCompetitions} />
          <HonorShowcase
            awards={homepageData.awardShowcaseEntries}
            hallOfFameEntries={homepageData.hallOfFameEntries}
          />
        </div>
      </main>
      <NewFooter />
    </div>
  );
}
