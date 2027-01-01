import type { Goal, Milestone, Product } from "./types";

/** From the chapter's own site (gfgkiit.in/about and /events), checked 27 December 2026. 2025 and 2026 are from the president's list of 2 January 2027. */
export const history: Milestone[] = [
  { when: "2020", title: "Twenty people and a hackathon", line: "The chapter started with 20 or so founding members. CodeRush 1.0 ran that November." },
  { when: "2021", title: "A hundred more", line: "Over 100 people joined. Talks and workshops went online, with four events before the end of March." },
  { when: "2022", title: "Ask us anything", line: "An open Q&A in January, then Coders Combat in February." },
  { when: "2023", title: "Build your own chatbot", line: "That was GPT.PY, in April. More than 1,000 people took part in something we ran that year." },
  { when: "2024", title: "A hall full of blockchain", line: "Relaython in January. Then Genesis 2K24, with three speakers in the Campus 17 auditorium." },
  { when: "2025", title: "Trapped, on purpose", line: "Trapped 2K25 was puzzles and quests, level after level. Hyperthon, LeagueForGeeks and Arbitrum Launchpad ran the same year." },
  { when: "2026", title: "Will it pass?", line: "Six events, from a heist in Trapped 2.0 to The Last Testcase, two days of coding rounds built like a placement test." },
  { when: "Now", title: "Something people use every semester", line: "KIITKatalog has helped more than 30,000 students, and over 150 of us keep the chapter going." },
];

/** The 30,000 is the chapter's own figure. The rest are the counters on KIITKatalog's own sign-in page, 27 December 2026. */
export const product: Product = {
  name: "KIITKatalog",
  href: "https://kiitkatalog.gfgkiit.in/",
  reach: "30,000+",
  line: "students helped by KIITKatalog, which we built.",
  about: "Past papers with solutions, and notes other students rated, sorted by branch and semester. It also finds you someone to swap sections with.",
  numbers: [
    { value: "1,289", label: "past papers" },
    { value: "4,200+", label: "AI solutions" },
    { value: "58", label: "subjects" },
    { value: "143", label: "contributors" },
  ],
  wide: { src: "/work/kiitkatalog.webp", width: 1904, height: 1120, alt: "KIITKatalog's home page, with buttons for section swap and for past papers and notes" },
  tall: { src: "/work/kiitkatalog-phone.webp", width: 780, height: 1600, alt: "The same page on a phone" },
};

/** Promises, each beside something real we can already show for it. */
export const goals: Goal[] = [
  { title: "You'll learn it by doing it", line: "Workshops, contests and talks across every domain, run by students a year or two ahead of you.", proof: "24 events since 2020, from CodeRush to The Last Testcase" },
  { title: "What we build gets used", line: "A project isn't finished when it's submitted. It's finished when somebody who isn't us opens it.", proof: "KIITKatalog, with 30,000+ students helped" },
  { title: "You'll be ready for what's next", line: "Interview practice and honest advice from people who just went through it.", proof: "Alumni at J.P. Morgan, Optum, Dell and BNY Mellon" },
];
