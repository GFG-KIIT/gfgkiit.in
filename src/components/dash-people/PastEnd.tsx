import { ButtonLink, Empty } from "@/components/dash";

/** For a page number past the last one, where "nobody yet" would be untrue. */
export const PastEnd = ({ href }: { href: string }) => <Empty title="Nothing on this page" action={<ButtonLink look="clear" href={href}>Go to the first page</ButtonLink>}>The list is shorter than it was.</Empty>;
