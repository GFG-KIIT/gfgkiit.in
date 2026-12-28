/** An address from a title: "Git & GitHub, night 2" becomes "git-github-night-2". The form and the server use the same one. */
export const slugFrom = (title: string) =>
  title.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, 60).replace(/-+$/, "");
