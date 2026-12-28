"use client";
import { Button } from "@/components/site/ui";

/** The browser makes the PDF. The print styles leave only the certificate, on one page. */
export const SavePdf = () => <Button type="button" onClick={() => window.print()}>Save as PDF</Button>;
