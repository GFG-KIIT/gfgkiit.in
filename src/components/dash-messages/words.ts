import { findTopic } from "@/components/contact/topics";

/** Someone wants a picture of them gone. These come before everything else. */
export const isTakedown = (topic: string) => /photo|take-?down/i.test(topic);
export const topicLabel = (topic: string) => (isTakedown(topic) ? "Take a photo down" : (findTopic(topic)?.label ?? topic));
export const stateLabel = { new: "New", open: "Open", done: "Done" } as const;
export type MessageState = keyof typeof stateLabel;

/** Opens the reader's own mail app with the address and subject filled in. The site can't know whether they press send. */
export function replyLink(email: string, name: string, topic: string) {
  const subject = isTakedown(topic) ? "Your photo on the GFG KIIT site" : `Your message to GFG KIIT: ${topicLabel(topic).toLowerCase()}`;
  return `mailto:${encodeURIComponent(email).replace("%40", "@")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Hi ${name},\r\n\r\n`)}`;
}
