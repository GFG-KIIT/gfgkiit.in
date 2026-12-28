import type { Domain } from "./types";

export const domains: Domain[] = [
  { slug: "web", name: "Web", line: "Ship a page tonight. Fix it in production tomorrow.", firstBuild: "A site your hostel actually uses" },
  { slug: "ai-ml", name: "AI/ML", line: "Teach a model something. Find out what it really learned.", firstBuild: "A classifier that knows momos from idlis" },
  { slug: "cloud-devops", name: "Cloud and DevOps", line: "Keep it running after everyone has closed their laptop.", firstBuild: "One push, one deploy, no panic" },
  { slug: "cyber-security", name: "Cyber Security", line: "Break it politely, then write down how.", firstBuild: "Your first capture-the-flag solve" },
  { slug: "competitive-programming", name: "Competitive Programming", line: "Two hours, five problems, one very loud accepted.", firstBuild: "A 30-day streak, with witnesses" },
  { slug: "app", name: "App", line: "Something your friends keep on their home screen.", firstBuild: "A mess-menu app with opinions" },
  { slug: "game", name: "Game", line: "Make it fun first. Make it pretty at 4 a.m.", firstBuild: "One level, one jump, one friend stuck on it" },
  { slug: "blockchain", name: "Blockchain", line: "Contracts that do what they say, and only that.", firstBuild: "A vote nobody can edit later" },
  { slug: "systems", name: "Systems", line: "Go below the framework and see who is doing the work.", firstBuild: "A tiny shell you wrote yourself" },
  { slug: "ui-ux", name: "UI/UX and Design", line: "Notice what annoys people. Remove it.", firstBuild: "A redesign, tested on five strangers" },
  { slug: "broadcasting", name: "Broadcasting", line: "Cameras, mics and streams. If you missed it, you can still watch it.", firstBuild: "A reel cut before the event ends" },
  { slug: "social-media", name: "Social Media", line: "Make someone stop scrolling, then give them a reason to stay.", firstBuild: "A post your whole batch shares" },
  { slug: "sponsorships", name: "Sponsorships and Partnerships", line: "Find the people who'll back an idea, then keep every promise you made them.", firstBuild: "One yes, from an email you wrote" },
  { slug: "marketing", name: "Marketing and Hype", line: "Fill the hall before the doors open.", firstBuild: "A poster people take photos of" },
  // Looks after the other domains. What its people may do is in src/lib/access.ts.
  { slug: "administration", name: "Administration", line: "Look after the other domains. Notice what’s stuck before anyone has to ask.", firstBuild: "Minutes that people who missed the meeting actually read" },
];
