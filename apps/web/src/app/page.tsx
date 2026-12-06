import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import Landing from "@/components/landing/Landing";
import { billingEnabled } from "@/lib/stripe";

// "/": the public home page, for everyone. Signed-in visitors get a link to their
// library instead of "Sign in" (the library lives at /library).
export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let signedIn = false;
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    signedIn = !!session?.user;
  } catch {
    signedIn = false;
  }
  const params = await searchParams;
  return (
    <Landing
      signedIn={signedIn}
      accountDeleted={params.deleted === "1"}
      paymentsOpen={billingEnabled()}
    />
  );
}
