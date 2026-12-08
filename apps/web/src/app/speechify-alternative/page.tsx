import GuidePage, { guideMetadata } from "@/components/landing/GuidePage";

const SLUG = "speechify-alternative";
export const metadata = guideMetadata(SLUG);

export default function Page() {
  return <GuidePage slug={SLUG} />;
}
