/** Content for the About page. There is no weekly timetable, so nothing here may name a day, a time or a fixed session. */

/** One way to spend some of your time. */
export type Bit = {
  /** Hours it takes. */
  hours: number;
  /** Index into `paces`: the lightest pace that includes it. */
  from: number;
  title: string;
  note: string;
};
export type Pace = { name: string; /** What someone gets out of giving this much. */ get: string };
export type FirstWeek = { title: string; line: string };
export type Question = { ask: string; /** The blunt answer, a few words at most. */ short: string; long: string };

export const paces: Pace[] = [
  { name: "Just curious", get: "You learn one thing a week, and you know who to ask when it breaks." },
  { name: "In a group", get: "You get a team, a half-finished project, and people who notice when you stop." },
  { name: "Building", get: "You finish something with your name on it and show it to a room." },
];

export const bits: Bit[] = [
  { title: "Learn", hours: 1, from: 0, note: "One small thing. A video, a chapter, a problem you can finish." },
  { title: "Try it", hours: 1, from: 0, note: "Type it out yourself. Reading along doesn't count." },
  { title: "Get unstuck", hours: 1, from: 1, note: "Show someone what's broken. Leave with it less broken." },
  { title: "Build", hours: 2, from: 1, note: "Your group, your project, not much talking." },
  { title: "Fix", hours: 2, from: 2, note: "The second half of building, and most of it." },
  { title: "Show it", hours: 1, from: 2, note: "Let people see what you made, even if it's bad." },
  { title: "Help out", hours: 1, from: 2, note: "Somebody is stuck where you were last month." },
];

export const firstMonth: FirstWeek[] = [
  { title: "Turn up", line: "Walk into an event and sit next to someone who looks lost. That's most of the room." },
  { title: "Copy something", line: "Pick a thing that exists and rebuild it, badly. Now you know where the hard parts are." },
  { title: "Want to quit", line: "It stops making sense right before it starts to. Come and say so. Nobody will be surprised." },
  { title: "Show it", line: "Two minutes in front of your group, broken bits included. Then somebody asks how you did it." },
];

export const questions: Question[] = [
  { ask: "Can anyone join?", short: "Anyone at KIIT can come.", long: "Make an account with your KIIT mail and RSVP to whatever you like. Members are different: you apply, and the lead of your domain or the president decides." },
  { ask: "Do I need to know coding already?", short: "No.", long: "If you already code, you'll be helping the person next to you. If you don't, they'll be helping you." },
  { ask: "Is it free?", short: "Yes.", long: "No joining fee, no paid tier, no T-shirt you have to buy." },
  { ask: "Will this hurt my CGPA?", short: "It can.", long: "Two hours a week won't. An all-night hackathon before a mid-sem will. We go quiet in exam weeks, and nobody chases you if you go quiet too." },
  { ask: "What if I'm the worst one there?", short: "For a week, maybe.", long: "Then someone newer walks in and asks you something, and you know the answer." },
  { ask: "I'm not in CSE. Is that a problem?", short: "Come anyway.", long: "Nobody checks your branch at the door. Compilers don't either." },
  { ask: "Do I get a certificate?", short: "Sometimes.", long: "Some events give one. A link to something you built will do more for you." },
  { ask: "Can I quit?", short: "Any time.", long: "No form, no awkward message. Tell us, or delete your account yourself." },
];
