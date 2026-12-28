import type { SiteInfo } from "./types";

/** Whether src/content/members.ts and alumni.ts hold invented people, so they always carry a note. Real people come from the database and never do. */
export const SAMPLE_PEOPLE = true;

export const site: SiteInfo = {
  name: "GFG KIIT",
  longName: "GeeksforGeeks Student Chapter, KIIT",
  place: "Bhubaneswar",
  about: "GFG KIIT is the GeeksforGeeks student chapter at KIIT. We learn in groups, build things that run, and stay till they do.",
  intro: "The GeeksforGeeks student chapter at KIIT, Bhubaneswar. Learning, building and growing together since 2020.",
  email: "gfg.cse@kiit.ac.in",
  socials: [
    { label: "Instagram", href: "https://instagram.com/gfg_kiit" },
    { label: "LinkedIn", href: "https://linkedin.com/company/geeksforgeeks-kiit" },
    { label: "GitHub", href: "https://github.com/GFG-KIIT" },
    { label: "YouTube", href: "https://www.youtube.com/channel/UC281oAcZl0asjjuvmnXh2PQ" },
    { label: "X", href: "https://x.com/gfg_kiit" },
  ],
  nav: [
    { label: "Home", href: "/" },
    { label: "About", href: "/about" },
    { label: "Events", href: "/events" },
    { label: "Members", href: "/members" },
    { label: "Memories", href: "/memories" },
    { label: "Contact", href: "/contact" },
  ],
};
