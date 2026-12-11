import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ErrorMessage } from "../components/feedback/Feedback";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Field, TextArea, TextInput } from "../components/ui/Field";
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
    <div className="stack">
      <h1>Add source material</h1>
      <p className="wl-muted">Paste text or upload a PDF. Next, choose a deck, what to read, and the kind of cards to create.</p>
      <Card>
        <form className="stack" onSubmit={(e) => void submit(e)}>
          <div className="row">
            <label className="choice">
              <input type="radio" name="kind" checked={kind === "text"} onChange={() => setKind("text")} /> Paste text
            </label>
            <label className="choice">
              <input type="radio" name="kind" checked={kind === "pdf"} onChange={() => setKind("pdf")} /> Upload a PDF
            </label>
          </div>
          <TextInput
            label={kind === "pdf" ? "Title (optional, defaults to the file name)" : "Title"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required={kind === "text"}
            maxLength={200}
          />
          {kind === "text" ? (
            <TextArea
              label="Text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={12}
              required
              maxLength={250000}
              hint="Lines starting with # become sections you can choose from."
            />
          ) : (
            <Field label="PDF file" hint="Up to 15 MB and 300 pages. It must contain selectable text: scanned pages are not read (no OCR yet).">
              {(id) => (
                <input id={id} type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              )}
            </Field>
          )}
          {error && <ErrorMessage>{error}</ErrorMessage>}
          {savedSource && <p><a href={`/sources/${savedSource}`}>Open the saved source</a></p>}
          {progress && <p role="status" className="wl-muted">{progress}</p>}
          <div>
            <Button type="submit" disabled={busy}>
              {busy ? "Saving…" : "Save source and continue"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
