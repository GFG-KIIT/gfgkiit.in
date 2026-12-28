import type { NextConfig } from "next";

/** Addresses from the old gfgkiit.in, so links in old posts and chats still land somewhere useful. */
export const redirects: NonNullable<NextConfig["redirects"]> = () => [
  { source: "/team", destination: "/members", permanent: true },
  { source: "/gallery", destination: "/memories", permanent: true },
  { source: "/alumni", destination: "/#alumni", permanent: true },
];
