import GuidePage, { guideMetadata } from "@/components/landing/GuidePage";

const SLUG = "listen-to-lecture-notes";
export const metadata = guideMetadata(SLUG);

export default function Page() {
  return <GuidePage slug={SLUG} />;
}
