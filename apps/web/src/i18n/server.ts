// Server side: the texts of one language, and the language of a visitor.
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, pickLang, type Lang } from "./core";

export { dictFor } from "./dict";

export async function visitorLang(): Promise<Lang> {
  return pickLang((await cookies()).get(LANG_COOKIE)?.value, (await headers()).get("accept-language"));
}
