import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import Landing from "@/components/landing/Landing";
import Library from "@/components/vera/Library";

// "/": the library for signed-in users, the public home page (server-rendered, for
// search engines too) for everyone else.
export default async function HomePage() {
  let signedIn = false;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    signedIn = !!session?.user;
  } catch {
    signedIn = false;
  }
  return signedIn ? <Library /> : <Landing />;
}
