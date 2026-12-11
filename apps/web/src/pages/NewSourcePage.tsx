import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ErrorMessage } from "../components/feedback/Feedback";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Field, TextArea, TextInput } from "../components/ui/Field";
import { GenerationSteps } from "../features/decks/GenerationSteps";
import { api } from "../services/api";
import { messageOf } from "../services/apiClient";

const MAX_PDF_BYTES = 15 * 1024 * 1024;

export function NewSourcePage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [kind, setKind] = useState<"text" | "pdf">("text");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedSource, setSavedSource] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    setSavedSource(null);
    let sourceId: string | null = null;
    try {
      let warnings: string[] = [];
      setProgress(kind === "pdf" ? "Reading the PDF…" : "Saving your source…");
      if (kind === "text") {
        const source = await api.createTextSource({ title, contentText: text });
        sourceId = source.id;
      } else {
        if (!file) throw new Error("Choose a PDF file first.");
        if (file.size > MAX_PDF_BYTES) throw new Error("That file is larger than 15 MB.");
        const result = await api.uploadPdf(file, title);
        sourceId = result.source.id;
        warnings = result.warnings;
      }
      const deckId = params.get("deckId");
      navigate(`/generate?sourceId=${sourceId}${deckId ? `&deckId=${deckId}` : ""}`, { state: { warnings } });
    } catch (err) {
      setError(messageOf(err) + (sourceId ? " Your source was saved, so nothing is lost." : ""));
      if (sourceId) setSavedSource(sourceId);
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <div className="make-deck-flow">
      <header className="make-deck-flow__header">
        <p><Link to="/library">← Library</Link></p>
        <h1>Make a deck</h1>
        <p className="wl-muted">Start with notes or a PDF. Next, choose a destination, a section or page range, and the cards you want to study.</p>
      </header>

      <GenerationSteps current="source" />

      <div className="source-layout">
        <form className="source-form" onSubmit={(event) => void submit(event)}>
          <Card>
            <div className="generation-panel-heading">
              <h2>Choose your source</h2>
              <p className="wl-muted">Your source stays in the Library so you can generate more cards from it later.</p>
            </div>

            <fieldset className="source-kind-picker">
              <legend>Source type</legend>
              <div className="source-kind-picker__options">
                <label className="source-kind-option">
                  <input
                    type="radio"
                    name="kind"
                    value="text"
                    checked={kind === "text"}
                    onChange={() => { setKind("text"); setError(null); }}
                  />
                  <span><strong>Paste notes</strong><small>Use text you already have.</small></span>
                </label>
                <label className="source-kind-option">
                  <input
                    type="radio"
                    name="kind"
                    value="pdf"
                    checked={kind === "pdf"}
                    onChange={() => { setKind("pdf"); setError(null); }}
                  />
                  <span><strong>Upload a PDF</strong><small>Choose pages after it is imported.</small></span>
                </label>
              </div>
            </fieldset>

            <TextInput
              label={kind === "pdf" ? "Title (optional)" : "Source title"}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required={kind === "text"}
              maxLength={200}
              hint={kind === "pdf" ? "Leave blank to use the file name." : "Use a name you will recognize in your Library."}
            />

            {kind === "text" ? (
              <TextArea
                label="Paste your notes"
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows={14}
                required
                maxLength={250000}
                hint="Use headings starting with # to make sections you can select later."
              />
            ) : (
              <Field label="PDF file" hint="Up to 15 MB and 300 pages. The PDF needs selectable text; scanned image-only pages are not supported.">
                {(id) => (
                  <input
                    id={id}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(null); }}
                  />
                )}
              </Field>
            )}
            {file && kind === "pdf" && (
              <p className="wl-muted">
                Selected: {file.name} · {(file.size / (1024 * 1024)).toFixed(1)} MB
              </p>
            )}
            {error && <ErrorMessage>{error}</ErrorMessage>}
            {savedSource && <p><Link to={`/sources/${savedSource}`}>Open the saved source</Link></p>}
            {progress && <p role="status" className="wl-muted">{progress}</p>}
            <div className="source-form__footer">
              <Button type="submit" disabled={busy || (kind === "pdf" && !file)}>
                {busy ? "Saving…" : "Save source and continue"}
              </Button>
            </div>
          </Card>
        </form>

        <aside className="source-layout__aside" aria-label="What happens next">
          <Card>
            <div className="generation-panel-heading">
              <h2>Next: set up your cards</h2>
              <p className="wl-muted">After saving, you’ll choose:</p>
            </div>
            <ol className="source-next-steps">
              <li>Which deck receives the drafts</li>
              <li>Whole source, a section, or PDF page range</li>
              <li>Card style and total card limit</li>
            </ol>
            <p className="generation-summary__note">New cards stay as drafts until you review and approve them.</p>
          </Card>
        </aside>
      </div>
    </div>
  );
}
