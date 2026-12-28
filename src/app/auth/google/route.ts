import { safeNext, sameOrigin } from "@/lib/account";
import { siteUrl, wired } from "@/lib/env";
import { getMe, supabase } from "@/lib/session";
import { go, goWrong, remember } from "../enter";

/** Sends someone to Google. Nothing is decided here: the callback checks who came back. */
async function start(next: unknown) {
  await remember(next);
  if (await getMe()) return go(safeNext(next) ?? "/me");
  // On a copy without Google, the sign-in page has its own form, or says accounts aren't open.
  if (!wired.google()) return go("/sign-in");
  const { data, error } = await (await supabase()).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${siteUrl()}/auth/callback`,
      // `hd` only tells Google which accounts to show first. It proves nothing, so the callback checks the address.
      queryParams: { hd: "kiit.ac.in", prompt: "select_account" },
      skipBrowserRedirect: true,
    },
  });
  return error || !data.url ? goWrong("again", next) : go(data.url);
}

export const GET = (request: Request) => start(new URL(request.url).searchParams.get("next"));
export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return new Response("Not allowed", { status: 403 });
  return start((await request.formData()).get("next"));
}
