import { redirect } from "next/navigation";

// The home page is public for everyone now; /about stays for old links.
export default function AboutPage() {
  redirect("/");
}
