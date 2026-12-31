import type { CaseFeedback } from "@/lib/modalities";
import type { SkillStatus, SemanticAvailability } from "@/lib/semantic-assessment";

const LABELS: Record<SkillStatus, string> = {
  correct: "Correct",
  partial: "Partially correct",
  incorrect: "Incorrect",
  not_addressed: "Not addressed",
  uncertain: "Uncertain / not assessable",
};

const STATUS: Record<Exclude<SemanticAvailability, "assessed">, string> = {
  not_configured: "Semantic grading is not configured. The built-in grade and feedback are available.",
  no_written_response: "No written observations or reasoning to assess.",
  rate_limited: "AI grading is temporarily rate-limited. Your built-in grade is still available.",
  unavailable: "AI grading could not be completed or validated. Your built-in grade is still available.",
};

export function SemanticFeedback({ feedback, pending }: { feedback: CaseFeedback; pending: boolean }) {
  const assessment = feedback.semanticAssessment;
  const availability = feedback.semanticAvailability;
  return (
    <section aria-label="Semantic skill assessment" className="reflection-card">
      <h3>Semantic skill assessment</h3>
      {assessment ? (
        <>
          <p className="hint">Provisional AI assessment of your written response against the case reference. Missing or uncertain evidence does not mean a skill is incorrect.</p>
          <dl>
            {assessment.skills.map((skill) => (
              <div key={skill.id} className="semantic-skill">
                <dt><strong>{skill.label}</strong> — {LABELS[skill.status]}</dt>
                {skill.evidence ? <dd>Your {skill.evidence.source}: “{skill.evidence.quote}”</dd> : null}
                {skill.reference ? <dd>Case reference: {skill.reference}</dd> : null}
              </div>
            ))}
          </dl>
        </>
      ) : (
        <p role="status">{pending ? "Assessing written observations and reasoning…" : availability && availability !== "assessed" ? STATUS[availability] : STATUS.unavailable}</p>
      )}
    </section>
  );
}
