import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { EmptyState, ErrorMessage, Loading } from "../components/feedback/Feedback";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Select } from "../components/ui/Field";
import { StatusPill } from "../components/ui/StatusPill";
import type { AvailableStudyMode } from "@witlab/contracts";
import { ModePicker, MODE_NAMES } from "../features/study/ModePicker";
import { useAsync } from "../hooks/useAsync";
import { api } from "../services/api";
import { messageOf } from "../services/apiClient";

export function DeckPage() {
  const { deckId = "" } = useParams();
  const navigate = useNavigate();
  const deck = useAsync(() => api.getDeck(deckId), [deckId]);
  const [studyMode, setStudyMode] = useState<AvailableStudyMode>("recall");
  const overview = useAsync(() => api.overview(deckId, studyMode), [deckId, studyMode]);
  const me = useAsync(() => api.me(), []);
  const active = useAsync(() => api.activeSessions(deckId), [deckId]);
  const sources = useAsync(() => api.listSources(), []);
  const [sourceId, setSourceId] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setError(null);
    try {
      navigate(`/study/${(await api.startSession(deckId, studyMode)).id}`);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  async function removeDeck() {
    if (!window.confirm("Delete this deck? Its cards will be kept, but will no longer be in a deck or available to study.")) return;
    setError(null);
    try {
      await api.deleteDeck(deckId);
      navigate("/library");
    } catch (err) {
      setError(messageOf(err));
    }
  }

  if (deck.loading && !deck.data) return <Loading />;
  if (!deck.data) return <ErrorMessage>{deck.error ?? "Deck not found."}</ErrorMessage>;

  const resumable = active.data?.items[0];

  return (
    <div className="stack">
      <div className="row-between">
        <div>
          <p>
            <Link to="/library">&larr; Library</Link>
          </p>
          <h1>{deck.data.title}</h1>
          {deck.data.description && <p className="wl-muted">{deck.data.description}</p>}
        </div>
        <Button variant="danger" onClick={() => void removeDeck()}>
          Delete deck
        </Button>
      </div>

      {error && <ErrorMessage>{error}</ErrorMessage>}

      <Card>
        <h2>Study</h2>
        {overview.data && (
          <p data-testid="deck-overview">
            {overview.data.dueCount} due &middot; {overview.data.newCount} new &middot; {overview.data.eligibleCount} studyable in {MODE_NAMES[studyMode]}
            {overview.data.nextDueAt && overview.data.dueCount === 0 && overview.data.newCount === 0
              ? ` · next review ${new Date(overview.data.nextDueAt).toLocaleString()}`
              : ""}
          </p>
        )}
        <details>
          <summary style={{ cursor: "pointer" }}>Study mode: <strong>{MODE_NAMES[studyMode]}</strong> (change)</summary>
          <ModePicker value={studyMode} onChange={setStudyMode} aiConfigured={me.data?.aiUsage.configured ?? false} />
        </details>
        <div className="row">
          <Button onClick={() => void start()} disabled={!overview.data || overview.data.dueCount + overview.data.newCount === 0}>
            Start studying
          </Button>
          {resumable && (
            <Link to={`/study/${resumable.id}`}>
              Resume session ({resumable.answered} of {resumable.total} answered)
            </Link>
          )}
        </div>
        <p className="wl-muted">{MODE_NAMES[studyMode]} mode: new cards and cards that are due. Recall studies every card type except written-answer cards; each written-answer card belongs to one of Explain, Connections or Apply.</p>
      </Card>

      <Card>
        <h2>Cards in this deck</h2>
        {deck.data.cards.length === 0 ? (
          <EmptyState title="This deck is empty">Generate cards from a source to start studying.</EmptyState>
        ) : (
          <ul className="list">
            {deck.data.cards.map((card) => (
              <li key={card.id} className="list-item">
                <details>
                  <summary style={{ cursor: "pointer" }}>{card.prompt}</summary>
                  <p><strong>{card.cardType === "open_ended" ? "Model answer" : "Answer"}:</strong> {card.answer}</p>
                  {card.explanation && <p className="wl-muted">{card.explanation}</p>}
                  {card.sourceRefs[0] && <blockquote className="wl-muted" style={{ margin: 0 }}>“{card.sourceRefs[0].excerpt}”</blockquote>}
                </details>
                {card.cardType === "open_ended" && <StatusPill tone="neutral">{`${MODE_NAMES[card.learningMode ?? "explain"]} (written)`}</StatusPill>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <h2>Generate more cards</h2>
        <p className="wl-muted">Choose a source and add new drafts to this deck. You’ll review them before they can be studied.</p>
        {sources.error && <ErrorMessage>{sources.error}</ErrorMessage>}
        <div className="row">
          <Select label="Source" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
            <option value="">Choose a source…</option>
            {sources.data?.items.filter((source) => source.status === "ready").map((source) => (
              <option key={source.id} value={source.id}>{source.title}</option>
            ))}
          </Select>
          <Button
            disabled={!sourceId}
            onClick={() => navigate(`/generate?sourceId=${sourceId}&deckId=${deckId}`)}
          >
            Continue to generation
          </Button>
          <Link to={`/sources/new?deckId=${deckId}`}>Add a new source</Link>
        </div>
        {sources.data?.items.every((source) => source.status !== "ready") && (
          <p className="wl-muted">Add a source first, then generate cards into this deck.</p>
        )}
      </Card>
    </div>
  );
}
