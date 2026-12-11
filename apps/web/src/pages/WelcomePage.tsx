import { Link } from "react-router-dom";
import { useAuth } from "../features/auth/AuthContext";
import "./welcome.css";

const steps = [
  {
    number: "1",
    title: "Bring it in",
    description: "Upload a PDF or paste text. We pull out the real text and structure.",
  },
  {
    number: "2",
    title: "Choose what counts",
    description: "Pick chapters or page ranges, so cards come only from what you need.",
  },
  {
    number: "3",
    title: "Approve every card",
    description: "Drafts show their source. Edit, keep or discard each card before you study.",
  },
  {
    number: "4",
    title: "Practise, honestly",
    description: "Answers are marked on what you wrote, not how sure you felt.",
  },
];

export function WelcomePage() {
  const { state } = useAuth();
  const signedIn = state.status === "signed-in";
  const createPath = signedIn ? "/sources/new" : "/register";
  const createState = signedIn ? undefined : { from: "/sources/new" };

  return (
    <div className="welcome-page">
      <div className="welcome-shell">
        <header className="welcome-header">
          <Link className="welcome-brand" to="/" aria-label="WitLab home">
            <span className="wl-brand__tile" aria-hidden="true">W</span>
            <span>WitLab</span>
          </Link>
          <nav className="welcome-nav" aria-label="Main">
            <a href="#how">How it works</a>
            {signedIn ? (
              <Link to="/home">Dashboard</Link>
            ) : (
              <Link to="/login" state={{ from: "/home" }}>Sign in</Link>
            )}
            <Link className="wl-button wl-button--primary" to={createPath} state={createState}>
              {signedIn ? "Create a deck" : "Get started"}
            </Link>
          </nav>
        </header>

        <main>
          <section className="welcome-hero" aria-labelledby="welcome-title">
            <div className="welcome-hero__copy">
              <p className="welcome-eyebrow">
                <span className="welcome-eyebrow__dot" aria-hidden="true" />
                Flashcards built from your own material
              </p>
              <h1 className="welcome-title" id="welcome-title">
                Turn what you read into what you <span className="welcome-highlight">know.</span>
              </h1>
              <p className="welcome-lede">
                <span className="welcome-lede__desktop">
                  Drop in a PDF or paste your notes. WitLab drafts cards from the pages you choose,
                  you approve every one, and practice brings each idea back right when you need it.
                </span>
                <span className="welcome-lede__mobile">
                  Drop in a PDF or paste notes. You approve every card, and practice brings each idea
                  back at the right time.
                </span>
              </p>
              <div className="welcome-actions">
                <Link className="wl-button wl-button--primary" to={createPath} state={createState}>
                  {signedIn ? "Create a deck" : "Create my first deck"}
                  <span aria-hidden="true">→</span>
                </Link>
                <Link className="wl-button wl-button--secondary" to={createPath} state={createState}>
                  Paste text instead
                </Link>
              </div>
            </div>

            <aside className="welcome-art" aria-label="A preview of studying with WitLab">
              <div className="welcome-art__recall" aria-hidden="true">
                <span>Recall</span>
                <strong>What is a cristae fold?</strong>
              </div>
              <div className="welcome-art__connections" aria-hidden="true">
                <span>Connections</span>
                <strong>How do structure and function relate?</strong>
              </div>
              <div className="welcome-art__explain" aria-hidden="true">
                <div className="welcome-art__explain-copy">
                  <span>Explain</span>
                  <strong>in your words</strong>
                </div>
              </div>
              <article className="welcome-study-card">
                <div className="welcome-study-card__meta">
                  <span className="wl-pill wl-pill--neutral">Approved card</span>
                  <span className="welcome-study-card__source">
                    <span className="welcome-study-card__chapter">Ch. 4 · </span>p. 31
                  </span>
                </div>
                <h2>Why does the inner membrane fold?</h2>
                <div className="welcome-study-card__answer">Type what you remember…</div>
                <div className="welcome-study-card__button">Check answer</div>
              </article>
              <div className="welcome-art__apply" aria-hidden="true">Apply</div>
            </aside>
          </section>

          <section className="welcome-how" id="how" aria-label="How it works">
            <ol className="welcome-steps">
              {steps.map((step) => (
                <li className="welcome-step" key={step.number}>
                  <span className="welcome-step__number">{step.number}</span>
                  <h3>{step.title}</h3>
                  <p>{step.description}</p>
                </li>
              ))}
            </ol>
          </section>
        </main>
      </div>
    </div>
  );
}
