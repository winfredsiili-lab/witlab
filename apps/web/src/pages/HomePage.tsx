import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ErrorMessage, Loading } from "../components/feedback/Feedback";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import "./home.css";
import { useAsync } from "../hooks/useAsync";
import { api } from "../services/api";
import { messageOf } from "../services/apiClient";

function StartHere() {
  return (
    <Card className="home-start">
      <div className="home-card__kicker">First time here</div>
      <h2>Start here</h2>
      <ol className="steps">
        <li><strong><Link to="/sources/new">Make a deck</Link></strong>: paste text or upload a PDF with selectable text.</li>
        <li><strong>Make cards</strong>: pick the part to read and generate draft cards. They quote the passage they came from.</li>
        <li><strong><Link to="/review">Review the drafts</Link></strong>: edit, approve and put them in a deck. Nothing is studied until you approve it.</li>
        <li><strong>Study</strong> the deck, then come back when cards are due.</li>
      </ol>
      <p className="wl-muted">Prefer to write your own cards? Create a deck in the <Link to="/library">Library</Link> and add cards by hand.</p>
    </Card>
  );
}

const localPreviewData = {
  me: {
    id: "00000000-0000-4000-8000-000000000001",
    email: "mutheu@example.test",
    displayName: "Mutheu",
    preferences: { sessionSize: 20, askConfidence: true },
    aiUsage: { configured: true, usedToday: 3, dailyLimit: 20, evaluationsUsedToday: 2, evaluationDailyLimit: 20 },
  },
  sources: { items: [], total: 3 },
  decks: {
    items: [
      {
        id: "00000000-0000-4000-8000-000000000002",
        title: "Cell Biology, Ch. 2–3",
        description: null,
        cardCount: 40,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-10T00:00:00.000Z",
      },
    ],
    total: 4,
  },
  drafts: { items: [], total: 14 },
  overview: { dueCount: 12, newCount: 4, eligibleCount: 40, nextDueAt: null },
  active: {
    items: [
      {
        id: "00000000-0000-4000-8000-000000000003",
        mode: "recall" as const,
        status: "active" as const,
        deckId: "00000000-0000-4000-8000-000000000002",
        deckTitle: "Cell Biology, Ch. 3–5",
        startedAt: "2026-12-10T00:00:00.000Z",
        endedAt: null,
        total: 40,
        answered: 18,
      },
      {
        id: "00000000-0000-4000-8000-000000000004",
        mode: "recall" as const,
        status: "active" as const,
        deckId: "00000000-0000-4000-8000-000000000005",
        deckTitle: "Intro to Macroeconomics",
        startedAt: "2026-12-09T00:00:00.000Z",
        endedAt: null,
        total: 40,
        answered: 32,
      },
    ],
  },
} satisfies {
  me: Awaited<ReturnType<typeof api.me>>;
  sources: Awaited<ReturnType<typeof api.listSources>>;
  decks: Awaited<ReturnType<typeof api.listDecks>>;
  drafts: Awaited<ReturnType<typeof api.listDrafts>>;
  overview: Awaited<ReturnType<typeof api.overview>>;
  active: Awaited<ReturnType<typeof api.activeSessions>>;
};

export function HomePage({ demo = false }: { demo?: boolean } = {}) {
  const navigate = useNavigate();
  const me = useAsync(() => (demo ? Promise.resolve(localPreviewData.me) : api.me()), [demo]);
  const sources = useAsync(() => (demo ? Promise.resolve(localPreviewData.sources) : api.listSources()), [demo]);
  const decks = useAsync(() => (demo ? Promise.resolve(localPreviewData.decks) : api.listDecks()), [demo]);
  const drafts = useAsync(() => (demo ? Promise.resolve(localPreviewData.drafts) : api.listDrafts()), [demo]);
  const overview = useAsync(() => (demo ? Promise.resolve(localPreviewData.overview) : api.overview()), [demo]);
  const active = useAsync(() => (demo ? Promise.resolve(localPreviewData.active) : api.activeSessions()), [demo]);
  const [error, setError] = useState<string | null>(null);

  const homeData = [sources, decks, drafts, overview, active];
  const ready = homeData.every((result) => !result.loading || result.data || result.error);
  const loadError = homeData.find((result) => result.error)?.error;
  const isNew = (sources.data?.total ?? 0) === 0 && (decks.data?.total ?? 0) === 0;
  const due = overview.data?.dueCount ?? 0;
  const draftCount = drafts.data?.total ?? 0;
  const sessions = active.data?.items ?? [];
  const deckItems = decks.data?.items ?? [];
  const name = me.data?.displayName ?? "there";
  const initial = name.charAt(0).toUpperCase();

  async function startReview() {
    setError(null);
    try {
      navigate(`/study/${(await api.startSession()).id}`);
    } catch (err) {
      setError(messageOf(err));
    }
  }

  return (
    <div className={`home${demo ? " home--preview" : ""}`}>
      <header className="home-header">
        <div className="home-greeting">
          <span className="home-avatar" aria-hidden="true">{initial}</span>
          <div className="home-greeting__copy">
            <span className="home-mobile-eyebrow">Welcome back</span>
            <h1 className="home-title">Hello, {name}</h1>
            <p className="home-header-lede">Here is what is worth your time today.</p>
          </div>
        </div>
        <div className="home-header-tools">
          {demo && <span className="home-preview-notice" role="status">Local preview</span>}
          <Link className="home-search" to={demo ? "/__preview/dashboard" : "/browse"} aria-label="Search decks and sources">
            <IconSearch />
            <span>Search decks and sources</span>
          </Link>
        </div>
      </header>

      {!ready && <Loading />}
      {loadError && <ErrorMessage>{loadError}</ErrorMessage>}
      {error && <ErrorMessage>{error}</ErrorMessage>}

      {ready && (
        <section className="home-overview" aria-label="Today's study tasks">
          <Card className="home-due-card">
            <div className="home-card-heading">
              <span>Due for review</span>
              <span className="home-today">Today</span>
            </div>
            <div className="home-due-main">
              <div className="home-due-ring" role="img" aria-label={`${due} cards due`}>
                <span className="home-due-ring__center">
                  <strong data-testid="due-count">{due}</strong>
                  <small>cards due</small>
                </span>
              </div>
              <div className="home-due-copy">
                <h2>
                  {due > 0
                    ? `${due} ${due === 1 ? "idea is" : "ideas are"} ready to come back.`
                    : "You are all caught up."}
                </h2>
                <p className="home-due-description">
                  {due > 0
                    ? "Review the ideas you have already learned and keep them fresh."
                    : "Study a deck and the cards you practise will return when they are due."}
                </p>
              </div>
            </div>
            <div className="home-due-actions">
              {due > 0 ? (
                <Button disabled={demo} onClick={() => void startReview()}>
                  Start review <IconArrow />
                </Button>
              ) : (
                <Link className="wl-button wl-button--primary" to={demo ? "/__preview/dashboard" : "/library"}>
                  See library <IconArrow />
                </Link>
              )}
              <Link className="home-secondary-link" to={demo ? "/__preview/dashboard" : "/progress"}>Why these cards?</Link>
            </div>
          </Card>

          <Link className="home-create-card" to={demo ? "/__preview/dashboard" : "/sources/new"}>
            <span className="home-create-icon" aria-hidden="true"><IconUpload /></span>
            <span className="home-create-copy">
              <strong>Make new study material</strong>
              <span className="home-create-copy__desktop">Import a PDF or paste notes, then choose what to turn into cards.</span>
              <span className="home-create-copy__mobile">Import a PDF or paste notes.</span>
            </span>
            <span className="home-create-chevron" aria-hidden="true"><IconChevron /></span>
            <span className="home-create-action">Import material <IconArrow /></span>
          </Link>
        </section>
      )}

      {ready && isNew ? (
        <StartHere />
      ) : ready && (
        <section className="home-resume" aria-labelledby="home-resume-title">
          <div className="home-section-heading">
            <h2 id="home-resume-title">Pick up where you left off</h2>
            <Link to={demo ? "/__preview/dashboard" : "/library"}>See library</Link>
          </div>
          <div className="home-resume-grid">
            {sessions.slice(0, 2).map((session, index) => (
              <Link
                key={session.id}
                className={`home-session-card home-session-card--${index === 0 ? "peach" : "mint"}`}
                to={demo ? "/__preview/dashboard" : `/study/${session.id}`}
              >
                <span className="home-session-badges">
                  <span>{session.mode.charAt(0).toUpperCase() + session.mode.slice(1)}</span>
                  <span>{session.status === "active" ? "In progress" : "Paused"}</span>
                </span>
                <strong>{session.deckTitle ?? "Untitled deck"}</strong>
                <span>{session.answered} of {session.total} cards seen</span>
              </Link>
            ))}

            {sessions.length === 0 && deckItems.slice(0, 2).map((deck, index) => (
              <Link
                key={deck.id}
                className={`home-session-card home-session-card--${index === 0 ? "peach" : "mint"}`}
                to={demo ? "/__preview/dashboard" : `/decks/${deck.id}`}
              >
                <span className="home-session-badges">
                  <span>Deck</span>
                  <span>Ready to study</span>
                </span>
                <strong>{deck.title}</strong>
                <span>{deck.cardCount} cards</span>
              </Link>
            ))}

            {draftCount > 0 && (
              <Link className="home-drafts-card" data-testid="drafts-card" to={demo ? "/__preview/dashboard" : "/review"}>
                <span className="home-drafts-card__eyebrow">Drafts waiting</span>
                <strong>{draftCount} cards need your review</strong>
                <span>Review drafts <IconArrow /></span>
              </Link>
            )}

            {sessions.length === 0 && deckItems.length === 0 && draftCount === 0 && (
              <p className="home-resume-empty">Your recent decks and drafts will show up here.</p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

function IconSearch() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}

function IconUpload() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
    </svg>
  );
}

function IconArrow() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14m-6-6 6 6-6 6" />
    </svg>
  );
}

function IconChevron() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}
