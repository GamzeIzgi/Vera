import { redirect } from "next/navigation";

// The privacy policy moved to /privacy (English first, Turkish below). This address
// stays because the Google sign-in consent screen and older links point to it.
export default function GizlilikRedirect() {
  redirect("/privacy");
}
