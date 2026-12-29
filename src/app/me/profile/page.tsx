import { getMeProfile } from "@/lib/data/profiles";
import { ProfileView } from "@/components/profile/profile-view";

export default async function MyProfilePage() {
  const { data, titles } = await getMeProfile();
  return <ProfileView initialData={data} titles={titles} />;
}
