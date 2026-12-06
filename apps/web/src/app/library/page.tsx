import Library from "@/components/vera/Library";

export const metadata = { title: "Library", robots: { index: false } };

// The signed-in user's documents and listens. (Signed out, it offers sign-in.)
export default function LibraryPage() {
  return <Library />;
}
