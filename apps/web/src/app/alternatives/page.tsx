import GuidePage, { guideMetadata } from "@/components/landing/GuidePage";

const SLUG = "alternatives";
export const metadata = guideMetadata(SLUG);

export default function Page() {
  return <GuidePage slug={SLUG} />;
}
