import type { AwardCompetitionCertificates } from "@/lib/contracts/award-gallery";
import { galleryHref } from "@/lib/award-gallery";
import { CertificateGallery } from "./certificates";
import { GalleryFrame } from "./frame";

export function AwardCompetition({
  data,
  search,
  selectedLevels,
  excludedLevels,
}: {
  data: AwardCompetitionCertificates;
  search?: React.ReactNode;
  selectedLevels?: string[];
  excludedLevels?: string[];
}) {
  return (
    <GalleryFrame
      stage={2}
      year={data.year}
      title={data.competitionTitle}
      description="点击证书查看大图与获奖信息。"
      navigationKey={`${data.competitionId}:${data.page.previousCursor ?? ""}:${data.page.nextCursor ?? ""}`}
    >
      {search}
      <CertificateGallery
        data={data}
        selectedLevels={selectedLevels}
        excludedLevels={excludedLevels}
        href={query => galleryHref({ year: data.year, competition: data.competitionId, ...query })}
      />
    </GalleryFrame>
  );
}
