import { NewFooter } from "@/components/marketing/new-footer";
import { NewNavbar } from "@/components/marketing/new-navbar";

export default async function ProfileLayout({
  children,
}: {
  children: React.ReactNode;
}) {


  return (
    <div className="relative min-h-screen bg-[linear-gradient(180deg,#f8fbff_0%,#f3f8fd_40%,#eef4fb_100%)]">
      <NewNavbar />
      <main className="safe-nav-pt-lg mx-auto max-w-5xl px-4 pb-12 md:px-6">
        {children}
      </main>
      <NewFooter />
    </div>
  );
}
