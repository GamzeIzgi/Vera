import GuidePage, { guideMetadata } from "@/components/landing/GuidePage";

const SLUG = "report-summary-audio";
export const metadata = guideMetadata(SLUG);

export default function Page() {
  return <GuidePage slug={SLUG} />;
}
