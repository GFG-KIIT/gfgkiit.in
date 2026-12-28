import type { AlumniMilestone, Company } from "./types";

/** Invented for the demo, so none of them is tied to a real company. */
export const alumni: AlumniMilestone[] = [
  { name: "Sanjana Mahapatra", avatar: "/avatars/sanjana-mahapatra.webp", batch: 2025, then: "Web lead", now: "Backend engineer at a bank", achievement: "Took a payments service from 40 minutes of downtime a month to none" },
  { name: "Pratik Hembram", avatar: "/avatars/pratik-hembram.webp", batch: 2024, then: "Systems lead", now: "Works on compilers", achievement: "First patch merged into an open-source compiler in their final year here" },
  { name: "Naina Kapoor", avatar: "/avatars/naina-kapoor.webp", batch: 2025, then: "Marketing head", now: "Product designer at a health startup", achievement: "A final-year project is now used by two clinics" },
  { name: "Bibhuti Rout", avatar: "/avatars/bibhuti-rout.webp", batch: 2023, then: "Contest lead", now: "Site reliability engineer", achievement: "Took a contest team to a national final, then taught the next one" },
  { name: "Aisha Siddiqui", avatar: "/avatars/aisha-siddiqui.webp", batch: 2024, then: "AI/ML lead", now: "Graduate student in machine learning", achievement: "Published a first paper from a project that started here" },
  { name: "Karthik Nambiar", avatar: "/avatars/karthik-nambiar.webp", batch: 2022, then: "One of the first ten members", now: "Started a company with two people they met here", achievement: "Hired four juniors from this chapter" },
];

/** Named by the president. The marks belong to the companies; where the files came from is in THIRD_PARTY.md. */
export const companies: Company[] = [
  { name: "J.P. Morgan", logo: "/companies/jpmorgan.svg", scale: 0.86 },
  { name: "Optum", logo: "/companies/optum.svg", scale: 0.8 },
  { name: "Dell", logo: "/companies/dell.svg", scale: 1.16 },
  { name: "BNY Mellon", logo: "/companies/bny-mellon.svg", scale: 1.12 },
];
