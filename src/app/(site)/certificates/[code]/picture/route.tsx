import { checkCertificate } from "@/components/certificates/check";
import { picture } from "@/components/certificates/Picture";
import { canDraw } from "@/components/certificates/words";

/** The certificate as a PNG. Asked for fresh every time, so one that was taken back stops being handed out. */
export async function GET(_: Request, { params }: RouteContext<"/certificates/[code]/picture">) {
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "X-Content-Type-Options": "nosniff" };
  const answer = await checkCertificate((await params).code);
  if (answer.state === "busy") return new Response("Too many tries. Wait ten minutes.", { status: 429, headers });
  if (answer.state !== "real") return new Response("No such certificate", { status: 404, headers });
  if (!canDraw(answer.certificate)) return new Response("This one has letters our picture can't draw. Open the certificate and save it as a PDF.", { status: 404, headers });
  return picture(answer.certificate, headers);
}
