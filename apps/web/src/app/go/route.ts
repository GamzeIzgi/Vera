import { APP_STORE_URL } from "@/components/landing/appStore";

// One link for social profiles (Instagram, X, TikTok): iPhone and iPad go straight to the
// App Store, everyone else to the website. ?src=instagram marks where the visit came from.

const IOS = /iPhone|iPad|iPod/i;

export function GET(request: Request) {
  const url = new URL(request.url);
  const ua = request.headers.get("user-agent") || "";
  const src = (url.searchParams.get("src") || "direct").replace(/[^\w-]/g, "").slice(0, 30) || "direct";
  const ios = IOS.test(ua);
  console.log(`[go] ${src} → ${ios ? "app-store" : "web"}`);

  let target: URL;
  if (ios) {
    target = new URL(APP_STORE_URL);
  } else {
    target = new URL("/", url.origin);
    target.searchParams.set("utm_source", src);
    target.searchParams.set("utm_medium", "social");
  }
  return new Response(null, {
    status: 302,
    headers: { Location: target.toString(), "Cache-Control": "no-store" },
  });
}
