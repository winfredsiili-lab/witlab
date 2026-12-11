import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  GENERATION_MAX_SCOPE_CHARS,
  type GenerateCardsResponse,
  type GenerationScope,
  type GenerationStyle,
} from "@witlab/contracts";
import { ErrorMessage, Loading } from "../components/feedback/Feedback";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Select, TextInput } from "../components/ui/Field";
import { GENERATION_CHUNK_TARGET_CHARS, planChunks } from "../features/decks/planChunks";
import { useAsync } from "../hooks/useAsync";
import { api } from "../services/api";
import { messageOf } from "../services/apiClient";

type ScopeMode = "all" | "section" | "range";
type GeneratedCard = GenerateCardsResponse["cards"][number];
type GenerationSummary = {
  requestedCount: number;
  cards: GeneratedCard[];
  candidatesReturned: number;
  discarded: GenerateCardsResponse["job"]["discarded"];
  failedParts: Array<{ part: number; message: string }>;
  notes: string[];
  totalParts: number;
};

function distributeScopes(scopes: GenerationScope[], requested: number): Array<{ scope: GenerationScope; maxCards: number }> {
  if (scopes.length === 0) return [];
  const selectedIndexes =
    requested >= scopes.length
      ? scopes.map((_, index) => index)
      : requested === 1
        ? [Math.floor((scopes.length - 1) / 2)]
        : Array.from({ length: requested }, (_, index) => Math.round((index * (scopes.length - 1)) / (requested - 1)));
  const perScope = Math.floor(requested / selectedIndexes.length);
  const remainder = requested % selectedIndexes.length;
  return selectedIndexes.map((scopeIndex, index) => ({
    scope: scopes[scopeIndex]!,
    maxCards: perScope + (index < remainder ? 1 : 0),
  }));
}

export function GeneratePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [sourceId, setSourceId] = useState(params.get("sourceId") ?? "");
  const [targetDeck, setTargetDeck] = useState(params.get("deckId") ?? "new");
  const [deckTitle, setDeckTitle] = useState("");
  const [scopeMode, setScopeMode] = useState<ScopeMode>("all");
  const [sectionId, setSectionId] = useState("");
  const [rangeStart, setRangeStart] = useState("1");
  const [rangeEnd, setRangeEnd] = useState("1");
  const [style, setStyle] = useState<GenerationStyle>("recall");
  const [count, setCount] = useState("6");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<GenerationSummary | null>(null);

  const me = useAsync(() => api.me(), []);
  const sources = useAsync(() => api.listSources(), []);
  const decks = useAsync(() => api.listDecks(), []);
  const source = useAsync(
    () => (sourceId ? api.getSource(sourceId) : Promise.resolve(null)),
    [sourceId],
  );
  const sections = useAsync(
    () => (sourceId ? api.sourceSections(sourceId) : Promise.resolve({ items: [] })),
    [sourceId],
  );
  const warnings = (location.state as { warnings?: string[] } | null)?.warnings ?? [];
  const selectedSource = source.data?.id === sourceId ? source.data : null;
  const isPdf = selectedSource?.sourceType === "pdf";
  const sourceSections = sections.loading ? [] : sections.data?.items ?? [];
  const readySources = useMemo(
    () => sources.data?.items.filter((item) => item.status === "ready") ?? [],
    [sources.data],
  );
  const canGenerate =
    Boolean(selectedSource) &&
    selectedSource?.status === "ready" &&
    me.data?.aiUsage.configured === true &&
    !source.loading &&
    !sections.loading;
  const requestedCount = Number(count);
  const validCount = Number.isInteger(requestedCount) && requestedCount >= 1 && requestedCount <= 12;
  const rangeFrom = Number(rangeStart);
  const rangeTo = Number(rangeEnd);
  const validRange =
    Number.isInteger(rangeFrom) &&
    Number.isInteger(rangeTo) &&
    rangeTo >= rangeFrom &&
    (isPdf ? rangeFrom >= 1 : rangeFrom >= 0 && rangeTo > rangeFrom) &&
    (!isPdf || rangeFrom <= (selectedSource?.pageCount ?? 0)) &&
    (!isPdf || rangeTo <= (selectedSource?.pageCount ?? 0)) &&
    (isPdf || rangeTo <= (selectedSource?.contentLength ?? 0));

  function clearResult() {
    setSummary(null);
    setError(null);
  }

  function chooseSource(id: string) {
    setSourceId(id);
    setScopeMode("all");
    setSectionId("");
    setRangeStart("1");
    setRangeEnd("1");
    clearResult();
    setParams({ ...(id ? { sourceId: id } : {}), ...(targetDeck !== "new" ? { deckId: targetDeck } : {}) });
  }

  function buildScope(): GenerationScope {
    if (scopeMode === "section") return { type: "section", sectionId };
    if (scopeMode === "range") {
      return isPdf
        ? { type: "pages", pageStart: Number(rangeStart), pageEnd: Number(rangeEnd) }
        : { type: "chars", charStart: Number(rangeStart), charEnd: Number(rangeEnd) };
    }
    return { type: "all" };
  }

  async function generate() {
    if (!selectedSource) return;
    setError(null);
    setSummary(null);
    setBusy(true);
    let destinationDeckId = targetDeck === "new" ? undefined : targetDeck;
    const failedParts: GenerationSummary["failedParts"] = [];
    const notes: string[] = [];
    const cards: GeneratedCard[] = [];
    const discarded: GenerationSummary["discarded"] = [];
    let candidatesReturned = 0;
    let totalParts = 1;

    try {
      const requested = Number(count);
      if (!Number.isInteger(requested) || requested < 1 || requested > 12) {
        throw new Error("Choose a total card limit from 1 to 12.");
      }
      if (scopeMode === "range" && !validRange) {
        throw new Error(isPdf ? "Choose a valid page range within this PDF." : "Choose a valid character range within this source.");
      }
      if (scopeMode === "section" && !sectionId) throw new Error("Choose a source section.");
      const selectedScope = buildScope();
      let scopes: GenerationScope[];
      if (selectedScope.type !== "all") {
        scopes = [selectedScope];
      } else {
        const pageLengths = isPdf ? (await api.sourcePages(sourceId)).items.map((page) => page.charLength) : null;
        const skippedPages =
          (selectedSource.contentLength ?? 0) > GENERATION_MAX_SCOPE_CHARS
            ? pageLengths?.filter((length) => length > GENERATION_CHUNK_TARGET_CHARS).length ?? 0
            : 0;
        if (skippedPages > 0) {
          notes.push(`${skippedPages} PDF page${skippedPages === 1 ? " is" : "s are"} too large to process in one part and ${skippedPages === 1 ? "was" : "were"} skipped.`);
        }
        scopes = planChunks(selectedSource.contentLength ?? 0, pageLengths);
      }

      const requests = distributeScopes(scopes, requested);
      totalParts = requests.length;
      if (requests.length === 0) {
        throw new Error("No readable part of this source fits the generation limit. Choose a smaller section or range.");
      }

      for (const [index, item] of requests.entries()) {
        try {
          const result = await api.generateCards(
            sourceId,
            item.scope,
            item.maxCards,
            style,
            destinationDeckId,
          );
          candidatesReturned += result.job.candidatesReturned;
          discarded.push(...result.job.discarded);
          cards.push(...result.cards);
          destinationDeckId ??= result.cards[0]?.targetDeckId ?? undefined;
        } catch (err) {
          failedParts.push({ part: index + 1, message: messageOf(err) });
        }
      }
      if (cards.length > 0 && !destinationDeckId) {
        throw new Error("The generated cards were not assigned to a deck. Please try again.");
      }
      if (cards.length > 0 && targetDeck === "new" && deckTitle.trim()) {
        try {
          await api.updateDeck(destinationDeckId!, { title: deckTitle.trim().slice(0, 120) });
        } catch (err) {
          notes.push(`Cards were saved to the new deck, but it could not be renamed: ${messageOf(err)}`);
        }
      }
      setSummary({ requestedCount: requested, cards, candidatesReturned, discarded, failedParts, notes, totalParts });
      if (cards.length === 0 && failedParts.length === totalParts) {
        setError("Every generation part failed. Your source and existing deck were not changed.");
      }
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  const selectedSection = sourceSections.find((section) => section.id === sectionId);
  const scopedTooLarge = scopeMode === "section" && (selectedSection?.textLength ?? 0) > GENERATION_MAX_SCOPE_CHARS;
  const reviewHref =
    summary?.cards.length && summary.cards[0]?.targetDeckId
      ? `/review?sourceId=${sourceId}&deckId=${summary.cards[0].targetDeckId}`
      : null;

  return (
    <div className="stack">
      <p><Link to="/library">← Library</Link></p>
      <h1>Generate cards</h1>
      <p className="wl-muted">Choose a source, choose a deck, then review the cards before studying.</p>

      {warnings.map((warning) => <p key={warning} className="wl-muted" role="status">{warning}</p>)}

      <Card>
        <div className="stack">
          <Select label="Source material" value={sourceId} onChange={(event) => chooseSource(event.target.value)}>
            <option value="">Choose a source…</option>
            {readySources.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </Select>
          <p className="wl-muted">
            Need to add material? <Link to={`/sources/new${targetDeck !== "new" ? `?deckId=${targetDeck}` : ""}`}>Add a source</Link>.
          </p>
          {sources.error && <ErrorMessage>{sources.error}</ErrorMessage>}
          {source.error && <ErrorMessage>{source.error}</ErrorMessage>}
          {source.loading && sourceId && <Loading />}
          {selectedSource && selectedSource.status !== "ready" && (
            <ErrorMessage>{selectedSource.errorMessage ?? "This source is not ready to generate cards."}</ErrorMessage>
          )}
          {me.data && !me.data.aiUsage.configured && (
            <p className="wl-muted">AI generation is not configured on this server. Your saved sources are still available in the Library.</p>
          )}
          {me.error && <ErrorMessage>{me.error}</ErrorMessage>}
          {sections.error && <ErrorMessage>{sections.error}</ErrorMessage>}
          {sources.data && readySources.length === 0 && (
            <p className="wl-muted">You don’t have a ready source yet. <Link to={`/sources/new${targetDeck !== "new" ? `?deckId=${targetDeck}` : ""}`}>Add source material</Link> first.</p>
          )}

          <Select
            label="Deck for these cards"
            value={targetDeck}
            onChange={(event) => {
              const next = event.target.value;
              setTargetDeck(next);
              setParams({ ...(sourceId ? { sourceId } : {}), ...(next !== "new" ? { deckId: next } : {}) });
              clearResult();
            }}
          >
            <option value="new">Create a new deck</option>
            {decks.data?.items.map((deck) => <option key={deck.id} value={deck.id}>{deck.title}</option>)}
          </Select>
          {targetDeck === "new" && (
            <TextInput
              label="New deck name (optional)"
              value={deckTitle}
              onChange={(event) => setDeckTitle(event.target.value)}
              maxLength={120}
              hint={selectedSource ? `Defaults to “${selectedSource.title}”.` : undefined}
            />
          )}

          {selectedSource && (
            <>
              {sections.loading && <p className="wl-muted" role="status">Loading source sections…</p>}
              <Select label="Part of the source" value={scopeMode} onChange={(event) => { setScopeMode(event.target.value as ScopeMode); clearResult(); }}>
                <option value="all">Whole source</option>
                {sourceSections.length > 0 && <option value="section">Choose a section</option>}
                <option value="range">{isPdf ? "Choose pages" : "Choose a text range"}</option>
              </Select>
              {scopeMode === "section" && (
                <Select label="Section" value={sectionId} onChange={(event) => { setSectionId(event.target.value); clearResult(); }}>
                  <option value="">Choose a section…</option>
                  {sourceSections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {"— ".repeat(section.level - 1)}{section.title} · {section.textLength.toLocaleString("en-US")} characters
                      {section.textLength > GENERATION_MAX_SCOPE_CHARS ? " · too long" : ""}
                    </option>
                  ))}
                </Select>
              )}
              {scopeMode === "range" && (
                <div className="row">
                  <TextInput
                    label={isPdf ? "First page" : "First character"}
                    type="number"
                    min={isPdf ? 1 : 0}
                    value={rangeStart}
                    onChange={(event) => { setRangeStart(event.target.value); clearResult(); }}
                  />
                  <TextInput
                    label={isPdf ? "Last page" : "End character (exclusive)"}
                    type="number"
                    min={1}
                    value={rangeEnd}
                    onChange={(event) => { setRangeEnd(event.target.value); clearResult(); }}
                  />
                </div>
              )}
              {scopedTooLarge && <p className="wl-hint">This section is over the {GENERATION_MAX_SCOPE_CHARS.toLocaleString("en-US")} character limit. Choose a smaller section or range.</p>}

              <Select label="Card style" value={style} onChange={(event) => { setStyle(event.target.value as GenerationStyle); clearResult(); }}>
                <option value="recall">Recall — facts and quick checks</option>
                <option value="explain">Explain — answer in your own words</option>
                <option value="connections">Connections — relate ideas</option>
                <option value="apply">Apply — use an idea in a scenario</option>
              </Select>
              <TextInput
                label="Maximum cards to create"
                type="number"
                min={1}
                max={12}
                value={count}
                onChange={(event) => { setCount(event.target.value); clearResult(); }}
                hint="This is the total limit, even when a long source needs multiple parts."
              />
              {!validCount && <p className="wl-hint">Enter a total from 1 to 12.</p>}
              <p className="wl-muted">
                Cards are checked for repeated questions and wait for your review before they can be studied.
                Each part reads up to {GENERATION_MAX_SCOPE_CHARS.toLocaleString("en-US")} characters; very long sources are sampled across up to 4 parts.
              </p>
            </>
          )}

          {error && <ErrorMessage>{error}</ErrorMessage>}
          <div>
            <Button
              disabled={
                !canGenerate ||
                busy ||
                !validCount ||
                (scopeMode === "section" && (!sectionId || scopedTooLarge)) ||
                (scopeMode === "range" && !validRange)
              }
              onClick={() => void generate()}
            >
              {busy ? "Generating…" : "Generate cards for review"}
            </Button>
          </div>
        </div>
      </Card>

      {busy && <p role="status" className="wl-muted">Generating cards from your selected material. This may take a little while.</p>}

      {summary && (
        <Card>
          <h2>{summary.failedParts.length > 0 ? "Generation partly complete" : "Generation complete"}</h2>
          <p role="status">
            {summary.cards.length} of {summary.requestedCount} requested cards created from {summary.candidatesReturned} suggestions.
          </p>
          {summary.failedParts.length > 0 && (
            <div role="alert">
              <p>{summary.failedParts.length} of {summary.totalParts} source parts failed. The cards from successful parts are saved.</p>
              <ul>{summary.failedParts.map((part) => <li key={part.part}>Part {part.part}: {part.message}</li>)}</ul>
            </div>
          )}
          {summary.notes.map((note) => <p key={note} className="wl-muted" role="status">{note}</p>)}
          {summary.discarded.length > 0 && (
            <details>
              <summary>{summary.discarded.length} suggestion{summary.discarded.length === 1 ? "" : "s"} not used</summary>
              <ul>{summary.discarded.map((item, index) => <li key={index}>{item.prompt ? `“${item.prompt}” — ` : ""}{item.reason}</li>)}</ul>
            </details>
          )}
          {reviewHref ? (
            <Link to={reviewHref}>Review {summary.cards.length} draft{summary.cards.length === 1 ? "" : "s"}</Link>
          ) : (
            <p className="wl-muted">No cards were created. Try a different section or source.</p>
          )}
        </Card>
      )}
    </div>
  );
}
