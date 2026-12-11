import "./generation.css";

type GenerationStep = "source" | "options" | "review";

const steps: Array<{ id: GenerationStep; label: string }> = [
  { id: "source", label: "Source" },
  { id: "options", label: "Deck & cards" },
  { id: "review", label: "Review" },
];

export function GenerationSteps({ current }: { current: GenerationStep }) {
  return (
    <ol className="generation-steps" aria-label="Make a deck steps">
      {steps.map((step, index) => (
        <li key={step.id} className={step.id === current ? "is-current" : ""} aria-current={step.id === current ? "step" : undefined}>
          <span className="generation-steps__number">{index + 1}</span>
          <span>{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
