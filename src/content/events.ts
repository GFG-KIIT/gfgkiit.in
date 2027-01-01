import type { ChapterEvent } from "./types";

/**
 * Up to Genesis 2K24: every event listed on gfgkiit.in/events, checked 27 December 2026. Genesis 2K24's time and hall are from the screen in its own photos. The longer stories are the old site's own, retold.
 * To announce one, add it here with its real start, end, venue and seats: the page prints a whole ticket with an RSVP form, and tears it when it's over.
 * `precision` says how much of the date is known, so nothing on the site shows a time nobody gave us.
 */
export const events: ChapterEvent[] = [
  // The next eleven are from the president's list of 2 January 2027, which gives only the year. Where `precision` is "year", the month is a placeholder that keeps his order, and the site never shows it. Two have real dates, from the university's approvals.
  {
    slug: "bit-by-bit-2-0", title: "Bit by Bit 2.0", kind: "recruitment", precision: "year",
    startsAt: "2026-12-01T00:00:00+05:30", endsAt: "2026-12-01T23:59:00+05:30",
    summary: "The second round of Bit by Bit, for our non-technical teams.",
    details: ["Another chance to show how you communicate, manage, create and organise, and to join one of the chapter's non-technical teams.", "Footfall: 1,000+"],
  },
  {
    slug: "bit-by-bit", title: "Bit by Bit", kind: "recruitment", precision: "year",
    startsAt: "2026-11-01T00:00:00+05:30", endsAt: "2026-11-01T23:59:00+05:30",
    summary: "Our recruitment drive, for technical and non-technical domains.",
    details: ["Students showed us what they could do, from technical skills to communication, creativity and organising, and applied to join the chapter's teams.", "Footfall: 1,500+"],
  },
  {
    slug: "the-last-testcase", title: "The Last Testcase: Will It Pass?", kind: "contest", domain: "competitive-programming", precision: "day",
    startsAt: "2026-10-10T00:00:00+05:30", endsAt: "2026-10-11T23:59:00+05:30", venue: "Campus 25",
    summary: "Two days of DSA and competitive programming, built like a placement coding test.",
    details: ["Teams of three. Day one was a two-and-a-half-hour contest, and the top 15 teams went through to a final just as long on day two. People solved problems and optimised their solutions against the clock, the way a placement assessment makes you.", "Footfall: 1,200+"],
  },
  {
    slug: "beyond-the-basics", title: "Beyond the Basics", kind: "orientation", precision: "day",
    startsAt: "2026-09-26T00:00:00+05:30", endsAt: "2026-09-26T23:59:00+05:30",
    summary: "Our orientation: who we are, what each domain does, and how to get involved.",
    details: ["Faculty spoke, the domains introduced themselves, and there were performances and activities in between.", "Footfall: 1,500+"],
  },
  {
    slug: "relaython-2-0", title: "Relaython 2.0", kind: "contest", domain: "competitive-programming", precision: "year",
    startsAt: "2026-03-01T00:00:00+05:30", endsAt: "2026-03-01T23:59:00+05:30",
    summary: "Competitive programming as a relay, solved in teams.",
    details: ["Teams worked through coding problems in a relay. It took algorithms, efficient code, coordination and a cool head under a time limit.", "Footfall: 1,000+"],
  },
  {
    slug: "trapped-2-0", title: "Trapped 2.0", kind: "contest", precision: "year",
    startsAt: "2026-01-01T00:00:00+05:30", endsAt: "2026-01-01T23:59:00+05:30",
    summary: "A heist, played through puzzles, clues and quests.",
    details: ["Teamwork, strategy and quick decisions got people through a series of logical challenges. It was a contest, but not the usual coding kind.", "Footfall: 1,200+"],
  },
  {
    slug: "leagueforgeeks", title: "LeagueForGeeks", kind: "hackathon", precision: "year",
    startsAt: "2025-10-01T00:00:00+05:30", endsAt: "2025-10-01T23:59:00+05:30",
    summary: "A development hackathon that was also a way into the chapter.",
    details: ["People teamed up, built practical projects and showed what they could do. It doubled as recruitment for GFG KIIT.", "Footfall: 1,200+"],
  },
  {
    slug: "arbitrum-launchpad", title: "Arbitrum Launchpad", kind: "workshop", domain: "blockchain", precision: "year",
    startsAt: "2025-08-01T00:00:00+05:30", endsAt: "2025-08-01T23:59:00+05:30",
    summary: "An introduction to blockchain and the Arbitrum ecosystem.",
    details: ["We covered Ethereum Layer 2 scaling, blockchain development, smart contracts and Arbitrum Stylus, and where a developer can go in Web3.", "Footfall: 800+"],
  },
  {
    slug: "orientation-2025", title: "Orientation 2025", kind: "orientation", precision: "year",
    startsAt: "2025-06-01T00:00:00+05:30", endsAt: "2025-06-01T23:59:00+05:30",
    summary: "A first look at the chapter, its domains and what you can do here.",
    details: ["Interactive activities, an introduction to the technical and non-technical domains, and a talk through what we run, such as hackathons and technical competitions.", "Footfall: 1,500+"],
  },
  {
    slug: "trapped-2k25", title: "Trapped 2K25", kind: "contest", precision: "year",
    startsAt: "2025-04-01T00:00:00+05:30", endsAt: "2025-04-01T23:59:00+05:30",
    summary: "Levels of puzzles and quests, from general knowledge to AI.",
    details: ["Each level tested something different: general knowledge, competitive programming, web development, and AI/ML. Getting through took technical knowledge, logic and teamwork.", "Footfall: 1,200+"],
  },
  {
    slug: "hyperthon", title: "Hyperthon", kind: "hackathon", precision: "year",
    startsAt: "2025-02-01T00:00:00+05:30", endsAt: "2025-02-01T23:59:00+05:30",
    summary: "A hackathon against the clock.",
    details: ["Student teams came up with an idea, built it and presented it, all within the time limit.", "Footfall: 1,000+"],
  },
  {
    slug: "genesis-2k24", title: "Genesis 2K24", kind: "talk", domain: "blockchain",
    startsAt: "2024-09-08T10:00:00+05:30", endsAt: "2024-09-08T23:59:00+05:30", precision: "start", venue: "Campus 17 Auditorium",
    summary: "Our blockchain event, with three speakers and a panel.",
    details: ["Rahul Singh, CEO of Swaransh IT Solutions, spoke about blockchain for compliance and against counterfeits. Rittik Das, founder of FilmFinance.App, showed what it can do for filmmaking. Syed Asad Kazmi, a Web3 engineer and Chainlink specialist, covered building on it.", "Then all three sat down together for a panel. QuillAudits, Cluster Protocol and Wagmi Tribe were partners."],
  },
  {
    slug: "relaython", title: "Relaython", kind: "hackathon", precision: "month",
    startsAt: "2024-01-01T00:00:00+05:30", endsAt: "2024-01-31T23:59:00+05:30",
    summary: "A hackathon run as a relay.",
    details: ["Teams of three raced through programming problems in relay: solve your part, then hand the code to a teammate. The aim was to finish every problem before time ran out. You could also enter alone.", "One room, full tables, and a box of Red Bull."],
  },
  {
    slug: "gpt-py", title: "GPT.PY", kind: "workshop", domain: "ai-ml", precision: "month",
    startsAt: "2023-04-01T00:00:00+05:30", endsAt: "2023-04-30T23:59:00+05:30",
    summary: "Build your own chatbot.",
    details: ["People came to build a chatbot, and to swap ideas about what the technology could do."],
  },
  {
    slug: "coders-combat", title: "Coders Combat", kind: "contest", domain: "competitive-programming", precision: "day",
    startsAt: "2022-02-13T00:00:00+05:30", endsAt: "2022-02-13T23:59:00+05:30",
    summary: "Battlefield KIIT, our coding contest.",
    details: ["More than 850 people registered, for a prize pool of ₹1.25 lakh.", "First place won an iPad Air, and second and third won Sony headphones. Everyone down to 50th got an Amazon voucher: ₹1,000 up to 25th, and ₹500 after that."],
  },
  {
    slug: "ask-me-anything", title: "Ask Me Anything", kind: "talk", precision: "day",
    startsAt: "2022-01-15T00:00:00+05:30", endsAt: "2022-01-15T23:59:00+05:30",
    summary: "An open session with Chaudhary Hamdan and Swarna Anand.",
    details: ["Both had landed internships at Goldman Sachs. They took questions and shared what helped them get there."],
  },
  {
    slug: "geek-i-knack", title: "Geek-I-Knack", kind: "workshop", precision: "day",
    startsAt: "2021-03-12T00:00:00+05:30", endsAt: "2021-03-14T23:59:00+05:30",
    summary: "A three-day practice run of a placement drive.",
    details: ["We ran it with other GeeksforGeeks chapters across India. It went through a whole placement drive, from the coding round to the HR interview, with help from people in the industry."],
  },
  {
    slug: "hashcode-2021", title: "Hashcode 2021", kind: "contest", domain: "competitive-programming", precision: "day",
    startsAt: "2021-02-24T00:00:00+05:30", endsAt: "2021-02-24T23:59:00+05:30",
    summary: "Google's team coding contest, hosted by us.",
    details: ["62 teams took part, 170 students in all. Our hub finished 93rd in the international rankings.", "Team Graff Vivid topped our table with 9,271,728 points."],
  },
  {
    slug: "dev-e03", title: "Dev E03", kind: "talk", precision: "day",
    startsAt: "2021-01-31T00:00:00+05:30", endsAt: "2021-01-31T23:59:00+05:30",
    summary: "The third Dev talk, with Samridhi Mehta.",
    details: ["Samridhi was a cloud engineer at Google, and talked about how she got there. The stream passed 400 views."],
    link: { label: "Watch the recording", href: "https://www.youtube.com/watch?v=WaVfNalbTg4" },
  },
  {
    slug: "coderush-1-2", title: "CodeRush 1.2", kind: "hackathon", precision: "day",
    startsAt: "2021-01-23T00:00:00+05:30", endsAt: "2021-01-23T23:59:00+05:30",
    summary: "The third CodeRush, on CodeChef.",
    details: ["A chance to practise, and to see where you stood against everyone else. The top of the table was considered for an interview to join the chapter."],
    link: { label: "Try the problems", href: "https://www.codechef.com/RUSH2021" },
  },
  {
    slug: "dev-e02", title: "Dev E02", kind: "talk", precision: "day",
    startsAt: "2020-12-27T00:00:00+05:30", endsAt: "2020-12-27T23:59:00+05:30",
    summary: "The second Dev talk, with Shashank Pathak.",
    details: ["Shashank, a former GeeksforGeeks mentor, talked about placements, competitive coding, his college routine and managing time. The episode passed 400 views."],
    link: { label: "Watch the recording", href: "https://www.youtube.com/watch?v=I6Q1v3D4gyw" },
  },
  {
    slug: "dev-e01", title: "Dev E01", kind: "talk", precision: "day",
    startsAt: "2020-12-20T00:00:00+05:30", endsAt: "2020-12-20T23:59:00+05:30",
    summary: "The first Dev talk, with Harsha Singh and Himanshu Tanwar.",
    details: ["DevCast was our live show on YouTube: a short talk, then questions from whoever was watching. Harsha and Himanshu, both recent KIIT graduates, opened it."],
    link: { label: "Watch the recording", href: "https://www.youtube.com/watch?v=w1Fv5JkyI8g" },
  },
  {
    slug: "coderush-1-1", title: "CodeRush 1.1", kind: "hackathon", precision: "day",
    startsAt: "2020-12-10T00:00:00+05:30", endsAt: "2020-12-10T23:59:00+05:30",
    summary: "The second CodeRush, on HackerEarth.",
    details: ["A chance to practise, and to see where you stood against everyone else. The top of the table was considered for an interview to join the chapter."],
    link: { label: "Try the problems", href: "https://www.hackerearth.com/challenges/college/CodeRush1_1/problems/" },
  },
  {
    slug: "coderush-1-0", title: "CodeRush 1.0", kind: "hackathon", precision: "day",
    startsAt: "2020-11-08T00:00:00+05:30", endsAt: "2020-11-08T23:59:00+05:30",
    summary: "Where it started, on CodeChef.",
    details: ["Our first coding contest. More than 270 students registered.", "The top three won the GeeksforGeeks placement preparation course, and everyone who took part got a ₹300 coupon for its courses."],
    link: { label: "Try the problems", href: "https://www.codechef.com/CRSH2020" },
  },
];
