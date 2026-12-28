/** Shared by the form and the server check, so they can't disagree. */
export const years = ["1st year", "2nd year", "3rd year", "4th year", "Postgrad or other"] as const;
/** The year we have already, or undefined when the form has to ask. An account keeps only 1 to 4, so an empty one can also mean "something else": whoever came through the welcome page has said so, and whoever the president added by hand is asked once. */
export const knownYear = (status: string, year?: number | null, last?: string | null) =>
  year ? years[year - 1] : status === "student" || status === "waiting" || last?.startsWith("Postgrad") ? years[4] : undefined;
export const teamOptions = ["I have a team", "Find me a team"] as const;
