import { kinds, type Kind } from "@/components/dash-meetings/limits";
import { isId } from "@/components/dash-tasks/shared";
import { mayEnter } from "@/lib/access";
import { asMe, getMe } from "@/lib/session";
import { getFile } from "@/lib/storage";

/** The only way to a file attached to minutes. The database is asked as the person every time: a draft's file is for whoever writes the minutes, a published one for whoever the meeting was for. */
export async function GET(_: Request, { params }: RouteContext<"/dashboard/meetings/[id]/file">) {
  const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex" };
  const missing = () => new Response("No such file, or it isn't open to you.", { status: 404, headers });
  const { id } = await params;
  const me = await getMe();
  if (!me || !mayEnter(me, "meetings") || !isId(id)) return missing();
  const [file] = await asMe((tx) => tx<{ path: string; name: string }[]>`select file_path as path, file_name as name from minutes where meeting_id = ${id} and file_path is not null`);
  const bytes = file && (await getFile("minutes", file.path));
  if (!bytes) return missing();
  // Always saved and never shown on our address: a PDF can carry scripts.
  return new Response(new Uint8Array(bytes), {
    headers: { ...headers, "Content-Type": kinds[file.path.split(".").pop() as Kind].type, "Content-Disposition": `attachment; filename="minutes.${file.path.split(".").pop()}"; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}` },
  });
}
