import { sameOrigin } from "@/lib/account";
import { go, leave } from "../enter";

export async function POST(request: Request) {
  if (!sameOrigin(request.headers)) return new Response("Not allowed", { status: 403 });
  await leave();
  const answer = go("/");
  // Half-written applications are kept in the browser, and the next person at this computer could read them there.
  answer.headers.set("Clear-Site-Data", '"storage"');
  return answer;
}
