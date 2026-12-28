import type { FormState } from "@/lib/forms";

/** What someone can write to us about, and how the form changes when they pick it. */
export type Topic = {
  slug: string;
  label: string;
  /** One more question, only for this kind of message. Never required. */
  extra?: { name: string; label: string; hint?: string; max: number; pick?: "domain" | "album" };
  message: string;
  hint: string;
  /** Somewhere that may answer them faster than we can. */
  aside?: { text: string; link: string; href: string };
};

export const topics: Topic[] = [
  {
    slug: "joining", label: "Joining",
    extra: { name: "domain", label: "Domain you’re curious about", max: 60, pick: "domain" },
    message: "What do you want to make?", hint: "“No idea yet” is a complete answer.",
    aside: { text: "Only want in?", link: "See how to join", href: "/join" },
  },
  {
    slug: "sponsoring", label: "Sponsoring",
    extra: { name: "company", label: "Company", max: 100 },
    message: "What would you like to back, and what do you need from us?", hint: "An event, prizes, dinner at 2 a.m. Rough dates help.",
    aside: { text: "Checking whether we’re serious?", link: "See our events", href: "/events" },
  },
  {
    slug: "speaking", label: "Speaking",
    extra: { name: "talk", label: "Working title", hint: "Bad titles are welcome. We’ll fix it together.", max: 120 },
    message: "What will the room know afterwards that it didn’t before?", hint: "Say if you’ve spoken before. It’s fine if you haven’t.",
  },
  {
    slug: "collaboration", label: "A collaboration",
    extra: { name: "group", label: "Your club, college or community", max: 100 },
    message: "What should we make together?", hint: "One idea is plenty to start with.",
  },
  {
    slug: "photo", label: "Take a photo down",
    extra: { name: "album", label: "Which album", max: 100, pick: "album" },
    message: "Which photo?", hint: "What’s in it, or where it sits in the album. You don’t have to say why.",
  },
  { slug: "other", label: "Something else", message: "Go on, we’re curious", hint: "Two lines will do." },
];
export const unpicked: Pick<Topic, "message" | "hint" | "extra" | "aside"> = { message: "Your message", hint: "Two lines will do." };
export const MESSAGE_MAX = 1500;
export const findTopic = (slug: string | null | undefined) => topics.find((t) => t.slug === slug);

/** The same message as a ready email, so nothing typed is wasted. */
export function asMail(to: string, values: FormState["values"]) {
  const topic = findTopic(values.about);
  const extra = topic?.extra && values[topic.extra.name];
  const body = [values.message, "", values.name, values.email, ...(extra ? [`${topic.extra!.label}: ${extra}`] : [])].join("\r\n");
  return `mailto:${to}?subject=${encodeURIComponent(`${topic?.label ?? "Hello"}, from ${values.name}`)}&body=${encodeURIComponent(body)}`;
}
