/** Shapes for everything the public site can show. Keep private fields out of here. */

export type DomainSlug =
  | "web" | "ai-ml" | "cloud-devops" | "cyber-security" | "competitive-programming" | "app"
  | "game" | "blockchain" | "systems" | "ui-ux" | "broadcasting"
  | "social-media" | "sponsorships" | "marketing" | "administration";

export type Domain = {
  slug: DomainSlug;
  name: string;
  /** One line, said the way a member would say it. */
  line: string;
  /** What a newcomer makes in their first month. */
  firstBuild: string;
};

export type EventKind = "workshop" | "contest" | "talk" | "hackathon" | "fest" | "orientation" | "recruitment";
export type EventStop = { /** ISO 8601 with the +05:30 offset. */ at: string; title: string; note: string };
export type ChapterEvent = {
  slug: string;
  title: string;
  kind: EventKind;
  domain?: DomainSlug;
  /** ISO 8601 with the +05:30 offset. */
  startsAt: string;
  endsAt: string;
  /** How much of the date is known. Leave it out when both times are real. "start" means the end time isn't known. "year" is for past events only, and the day and month in `startsAt` are then just a place in the order. */
  precision?: "start" | "day" | "month" | "year";
  venue?: string;
  summary: string;
  /** Short paragraphs for the event's own page, and for its album afterwards. */
  details?: string[];
  bring?: string[];
  schedule?: EventStop[];
  /** Places. */
  seats?: number;
  /** A recording, or the problems. */
  link?: { label: string; href: string };
  /** Called off. It stays listed until its date has passed, without an RSVP. */
  cancelled?: boolean;
  /** Booking stops here. Without it, booking stops when the event ends. */
  rsvpClosesAt?: string;
};

/** Everything the public may know about a member. Do not add roll numbers, phone numbers or personal emails. */
export type Member = {
  name: string;
  role: string;
  /** Some of the core team belong to no single domain. */
  domain?: DomainSlug;
  /** Year of study. Left out when we don't know it. */
  year?: 1 | 2 | 3 | 4;
  /** Path under /public, or an address in storage. Without one, their initials are set in metal. */
  avatar?: string;
  social: { linkedin?: string; github?: string; instagram?: string };
};
/** How much they signed up for. It decides the size of their drop on the wall. */
export type Rank = "core" | "lead" | "member";
export type Person = Member & { rank: Rank };

/** `when` is a year, or "Now". */
export type Milestone = { when: string; title: string; line: string };
export type Goal = { title: string; line: string; /** Something real that already shows it. */ proof: string };

export type AlumniMilestone = {
  name: string;
  avatar?: string;
  /** Year they graduated. */
  batch: number;
  /** What they did here. */
  then: string;
  /** What they do now. No company names for invented people. */
  now: string;
  /** The thing worth celebrating. */
  achievement: string;
};
/** Where alumni work. `logo` is a file under /public/companies. `scale` evens out logos that are drawn taller or shorter than the others. */
export type Company = { name: string; logo: string; scale: number };

export type Photo = { /** Path under /public, or an address in storage. */ src: string; width: number; height: number; alt: string; caption?: string };
/** Photos and a few words. `date` is ready to print. */
export type Album = { slug: string; title: string; date?: string; place?: string; text: string[]; link?: { label: string; href: string }; photos: Photo[] };

/** Something the chapter made that people use. */
export type Product = { name: string; href: string; reach: string; line: string; about: string; numbers: { value: string; label: string }[]; wide: Photo; tall: Photo };

export type SiteInfo = {
  name: string;
  longName: string;
  place: string;
  /** One sentence that says what the chapter is. */
  about: string;
  /** The line beside the first headline. Says who and where, and leaves the rest to `about`. */
  intro: string;
  email: string;
  socials: { label: string; href: string }[];
  nav: { label: string; href: string }[];
};
