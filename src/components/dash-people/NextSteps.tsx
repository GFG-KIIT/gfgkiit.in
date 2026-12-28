import styles from "./handover.module.css";

/** What a handover leaves to people. Shown to the old president as they finish and to the new one when they start. */
export function NextSteps({ email, taking }: { email: string; /** Read by the person taking over. */ taking?: boolean }) {
  const steps = [
    { title: "The chapter's Google account", line: `${taking ? "Get" : "Hand over"} its password, and change the recovery phone and email to ${taking ? "yours" : "theirs"}. Do the same for ${email} and the social accounts.` },
    { title: "Roles for the new team", line: `Everyone starts the year as a member. ${taking ? "Open People and give" : "The new president opens People and gives"} each lead and core member their title and access. Until then nobody else can run events or scan passes.` },
    { title: "What was still open", line: "Messages, tasks and sponsors keep the person they had. Look through them and pass on what belongs to someone who left." },
  ];
  return (
    <ol className={styles.next}>
      {steps.map((s) => <li key={s.title}><strong>{s.title}</strong><p>{s.line}</p></li>)}
    </ol>
  );
}
