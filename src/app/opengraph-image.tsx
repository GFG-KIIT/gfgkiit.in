import { site } from "@/lib/content";
import { contentType, size, socialCard } from "@/lib/social-card";

export const alt = `${site.longName}, with its mark in chrome and green glass`;
export { contentType, size };

export default function Image() {
  return socialCard({ shape: "mark", title: site.name, lines: [`The GeeksforGeeks student chapter at KIIT, ${site.place}`] });
}
