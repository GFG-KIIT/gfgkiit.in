import { mayEnter } from "@/lib/access";
import { asMe, getMe } from "@/lib/session";
import { getFile } from "@/lib/storage";

/** The only way to a bill's file. The database is asked as the person every time, so losing the role means losing the file. */
export async function GET(_: Request, { params }: RouteContext<"/dashboard/money/bills/[id]/file">) {
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Robots-Tag": "noindex",
  };
  const missing = () => new Response("No such bill, or it isn't open to you.", { status: 404, headers });
  const { id } = await params;
  const me = await getMe();
  if (!me || !mayEnter(me, "money") || !/^[0-9a-f-]{36}$/i.test(id)) return missing();
  const [bill] = await asMe((tx) => tx<{ path: string | null; day: string }[]>`select file_path as path, spent_on::text as day from bills where id::text = ${id.toLowerCase()}`);
  const bytes = bill?.path ? await getFile("bills", bill.path) : null;
  if (!bytes) return missing();
  const pdf = bill.path!.endsWith(".pdf");
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...headers,
      "Content-Type": pdf ? "application/pdf" : "image/webp",
      // A PDF can carry scripts, so it is saved and never shown on our address.
      "Content-Disposition": `${pdf ? "attachment" : "inline"}; filename="bill-${bill.day}.${pdf ? "pdf" : "webp"}"`,
    },
  });
}
