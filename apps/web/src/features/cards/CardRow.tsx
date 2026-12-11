import type { CardListItem } from "@witlab/contracts";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { StatusPill } from "../../components/ui/StatusPill";
import { CardEditor } from "./CardEditor";

const TYPE_NAMES: Record<string, string> = {
  term_definition: "Term / definition",
  short_answer: "Short answer",
  multiple_choice: "Multiple choice",
  numeric: "Number",
  open_ended: "Written answer",
};
const MODE_NAMES: Record<string, string> = { explain: "Explain", connections: "Connections", apply: "Apply" };

interface CardRowProps {
  card: CardListItem;
  onChanged: () => void;
  onDelete: () => void;
}

export function CardRow({ card, onChanged, onDelete }: CardRowProps) {
  const [editing, setEditing] = useState(false);
  const spec = card.answerSpec as { choices?: string[]; acceptedAnswers?: string[]; value?: number; tolerance?: number } | null;
  const criteria = (card.rubric as { criteria?: string[] } | null)?.criteria ?? [];

  return (
    <li className="list-item" data-testid="library-card" style={{ display: "block" }}>
      <details>
        <summary style={{ cursor: "pointer" }}>
          <span>{card.prompt}</span>{" "}
          <StatusPill tone={card.status === "approved" ? "success" : card.status === "rejected" ? "error" : "neutral"}>{card.status}</StatusPill>{" "}
          {card.status === "approved" && card.decks.length === 0 && <StatusPill tone="error">not in a deck: cannot be studied</StatusPill>}
        </summary>
        {editing ? (
          <div style={{ marginTop: "var(--space-2)" }}>
            <CardEditor
              card={card}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false);
                onChanged();
              }}
            />
          </div>
        ) : (
          <div className="stack-sm" style={{ marginTop: "var(--space-2)" }}>
            <p className="wl-muted">
              {TYPE_NAMES[card.cardType]}
              {card.learningMode ? ` · ${MODE_NAMES[card.learningMode]} mode` : ""}
              {card.origin === "manual" ? " · made by you" : " · made by AI"}
            </p>
            <p><strong>{card.cardType === "open_ended" ? "Model answer" : "Answer"}:</strong> {card.answer}</p>
            {spec?.choices && <p className="wl-muted">Choices: {spec.choices.join(" · ")}</p>}
            {spec?.acceptedAnswers && spec.acceptedAnswers.length > 1 && <p className="wl-muted">Also accepted: {spec.acceptedAnswers.slice(1).join(" · ")}</p>}
            {spec?.value !== undefined && <p className="wl-muted">Accepts {spec.value} ± {spec.tolerance ?? 0}</p>}
            {criteria.length > 0 && <p className="wl-muted">Criteria: {criteria.join(" · ")}</p>}
            {card.explanation && <p><strong>Why:</strong> {card.explanation}</p>}
            {card.sourceRefs.map((ref, index) => (
              <blockquote key={index} className="wl-muted" style={{ margin: 0 }}>
                “{ref.excerpt}”
                <br />
                {ref.sourceId ? <Link to={`/sources/${ref.sourceId}`}>{ref.sourceTitle}</Link> : ref.sourceTitle}
                {ref.pageStart ? `, page ${ref.pageStart}` : ""}
              </blockquote>
            ))}
            <p className="wl-muted">
              In decks:{" "}
              {card.decks.length === 0
                ? "none"
                : card.decks.map((deck, index) => (
                    <span key={deck.id}>
                      {index > 0 ? ", " : ""}
                      <Link to={`/decks/${deck.id}`}>{deck.title}</Link>
                    </span>
                  ))}
            </p>
            {card.status === "approved" && card.decks.length === 0 && (
              <p className="wl-muted">This existing card is preserved, but cannot be studied until it belongs to a deck. New cards are generated directly into decks.</p>
            )}
            <div className="row">
              {card.status === "approved" && <Button variant="secondary" onClick={() => setEditing(true)}>Edit</Button>}
              {card.status === "draft" && <Link to="/review">Review this draft</Link>}
              <Button variant="danger" onClick={onDelete}>Delete</Button>
            </div>
          </div>
        )}
      </details>
    </li>
  );
}
