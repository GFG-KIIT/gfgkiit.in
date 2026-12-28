import s from "./recruitment.module.css";

/** 1 to 5 in one tap. Goes inside an ActionForm. */
export function ScorePick({ start }: { start: number | null }) {
  return (
    <fieldset role="radiogroup" className={s.scores} aria-describedby="score-ends">
      <legend>Your score</legend>
      <div>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}>
            <input type="radio" name="score" value={n} defaultChecked={start === n} required />
            <span>{n}</span>
          </label>
        ))}
      </div>
      <p id="score-ends"><i>1 is a clear no</i> <i>5 is a clear yes</i></p>
    </fieldset>
  );
}
