import type { ChapterEvent } from "./types";

/**
 * Every event listed on gfgkiit.in/events, checked 27 December 2026. Genesis 2K24's time, hall and speakers are from the screen in its own photos.
 * To announce one, add it here with its real start, end, venue and seats: the page prints a whole ticket with an RSVP form, and tears it when it's over.
 * `precision` says how much of the date is known, so nothing on the site shows a time nobody gave us.
 */
export const events: ChapterEvent[] = [
  {
    slug: "genesis-2k24", title: "Genesis 2K24", kind: "talk", domain: "blockchain",
    startsAt: "2024-09-08T10:00:00+05:30", endsAt: "2024-09-08T23:59:00+05:30", precision: "start", venue: "Campus 17 Auditorium",
    summary: "Our blockchain event, with three speakers and a panel.",
    details: ["Rahul Singh, Syed Asad Kazmi and Rittik Das spoke, then sat down together for a panel. QuillAudits, Cluster Protocol and Wagmi Tribe were partners."],
  },
  {
    slug: "relaython", title: "Relaython", kind: "hackathon", precision: "month",
    startsAt: "2024-01-01T00:00:00+05:30", endsAt: "2024-01-31T23:59:00+05:30",
    summary: "Our creative hackathon.",
    details: ["One room, full tables, and a box of Red Bull."],
  },
  {
    slug: "gpt-py", title: "GPT.PY", kind: "workshop", domain: "ai-ml", precision: "month",
    startsAt: "2023-04-01T00:00:00+05:30", endsAt: "2023-04-30T23:59:00+05:30",
    summary: "Build your own chatbot.",
  },
  {
    slug: "coders-combat", title: "Coders Combat", kind: "contest", domain: "competitive-programming", precision: "day",
    startsAt: "2022-02-13T00:00:00+05:30", endsAt: "2022-02-13T23:59:00+05:30",
    summary: "Battlefield KIIT, our coding contest.",
  },
  {
    slug: "ask-me-anything", title: "Ask Me Anything", kind: "talk", precision: "day",
    startsAt: "2022-01-15T00:00:00+05:30", endsAt: "2022-01-15T23:59:00+05:30",
    summary: "An open session with Chaudhary Hamdan and Swarna Anand.",
  },
  {
    slug: "geek-i-knack", title: "Geek-I-Knack", kind: "workshop", precision: "day",
    startsAt: "2021-03-12T00:00:00+05:30", endsAt: "2021-03-14T23:59:00+05:30",
    summary: "Three days of advanced coding techniques.",
  },
  {
    slug: "hashcode-2021", title: "Hashcode 2021", kind: "contest", domain: "competitive-programming", precision: "day",
    startsAt: "2021-02-24T00:00:00+05:30", endsAt: "2021-02-24T23:59:00+05:30",
    summary: "Hashcode day at the chapter.",
  },
  {
    slug: "dev-e03", title: "Dev E03", kind: "talk", precision: "day",
    startsAt: "2021-01-31T00:00:00+05:30", endsAt: "2021-01-31T23:59:00+05:30",
    summary: "The third Dev talk, with Samridhi Mehta.",
    link: { label: "Watch the recording", href: "https://www.youtube.com/watch?v=WaVfNalbTg4" },
  },
  {
    slug: "coderush-1-2", title: "CodeRush 1.2", kind: "hackathon", precision: "day",
    startsAt: "2021-01-23T00:00:00+05:30", endsAt: "2021-01-23T23:59:00+05:30",
    summary: "The third CodeRush, on CodeChef.",
    link: { label: "Try the problems", href: "https://www.codechef.com/RUSH2021" },
  },
  {
    slug: "dev-e02", title: "Dev E02", kind: "talk", precision: "day",
    startsAt: "2020-12-27T00:00:00+05:30", endsAt: "2020-12-27T23:59:00+05:30",
    summary: "The second Dev talk, with Shashank Pathak.",
    link: { label: "Watch the recording", href: "https://www.youtube.com/watch?v=I6Q1v3D4gyw" },
  },
  {
    slug: "dev-e01", title: "Dev E01", kind: "talk", precision: "day",
    startsAt: "2020-12-20T00:00:00+05:30", endsAt: "2020-12-20T23:59:00+05:30",
    summary: "The first Dev talk, with Harsha Singh and Himanshu Tanwar.",
    link: { label: "Watch the recording", href: "https://www.youtube.com/watch?v=w1Fv5JkyI8g" },
  },
  {
    slug: "coderush-1-1", title: "CodeRush 1.1", kind: "hackathon", precision: "day",
    startsAt: "2020-12-10T00:00:00+05:30", endsAt: "2020-12-10T23:59:00+05:30",
    summary: "The second CodeRush, on HackerEarth.",
    link: { label: "Try the problems", href: "https://www.hackerearth.com/challenges/college/CodeRush1_1/problems/" },
  },
  {
    slug: "coderush-1-0", title: "CodeRush 1.0", kind: "hackathon", precision: "day",
    startsAt: "2020-11-08T00:00:00+05:30", endsAt: "2020-11-08T23:59:00+05:30",
    summary: "Where it started, on CodeChef.",
    link: { label: "Try the problems", href: "https://www.codechef.com/CRSH2020" },
  },
];
