import GuidePage, { guideMetadata } from "@/components/landing/GuidePage";

const SLUG = "read-printed-page-aloud";
export const metadata = guideMetadata(SLUG);

export default function Page() {
  return <GuidePage slug={SLUG} />;
}
