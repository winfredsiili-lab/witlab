import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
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
import { StatusPill } from "../components/ui/StatusPill";
import { GenerationSteps } from "../features/decks/GenerationSteps";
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

const styleOptions: Array<{ value: GenerationStyle; title: string; description: string }> = [
  { value: "recall", title: "Recall", description: "Facts, terms, and quick checks" },
  { value: "explain", title: "Explain", description: "Answer in your own words" },
  { value: "connections", title: "Connections", description: "Link related ideas" },
  { value: "apply", title: "Apply", description: "Use ideas in a scenario" },
];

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
  const selectedSource = source.data?.id === sourceId ? source.data : null;
  const isPdf = selectedSource?.sourceType === "pdf";
  const sections = useAsync(
    () => (sourceId ? api.sourceSections(sourceId) : Promise.resolve({ items: [] })),
    [sourceId],
  );
  const pages = useAsync(
    () => (sourceId && isPdf ? api.sourcePages(sourceId) : Promise.resolve({ items: [] })),
    [sourceId, isPdf],
  );
  const warnings = (location.state as { warnings?: string[] } | null)?.warnings ?? [];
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
    !sections.loading &&
    (!isPdf || !pages.loading);
  const requestedCount = Number(count);
  const validCount = Number.isInteger(requestedCount) && requestedCount >= 1 && requestedCount <= 12;
  const rangeFrom = Number(rangeStart);
  const rangeTo = Number(rangeEnd);
  const pageRangeCharacters = isPdf
    ? (pages.data?.items.slice(Math.max(0, rangeFrom - 1), rangeTo).reduce((total, page) => total + page.charLength, 0) ?? 0)
    : 0;
  const validRange =
    Number.isInteger(rangeFrom) &&
    Number.isInteger(rangeTo) &&
    rangeTo >= rangeFrom &&
    (isPdf ? rangeFrom >= 1 : rangeFrom >= 0 && rangeTo > rangeFrom) &&
    (!isPdf || rangeFrom <= (selectedSource?.pageCount ?? 0)) &&
    (!isPdf || rangeTo <= (selectedSource?.pageCount ?? 0)) &&
    (isPdf
      ? !pages.loading && !pages.error && pageRangeCharacters <= GENERATION_MAX_SCOPE_CHARS
      : rangeTo <= (selectedSource?.contentLength ?? 0) && rangeTo - rangeFrom <= GENERATION_MAX_SCOPE_CHARS);

  useEffect(() => {
    if (!selectedSource) return;
    setRangeStart(isPdf ? "1" : "0");
    setRangeEnd(isPdf ? String(Math.max(1, selectedSource.pageCount ?? 1)) : String(selectedSource.contentLength ?? 1));
  }, [selectedSource?.id, selectedSource?.contentLength, selectedSource?.pageCount, isPdf]);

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
  const selectedDeckName =
    targetDeck === "new"
      ? deckTitle.trim() || selectedSource?.title || "New deck"
      : decks.data?.items.find((deck) => deck.id === targetDeck)?.title ?? "Selected deck";
  const scopeSummary =
    scopeMode === "section"
      ? selectedSection?.title ?? "Choose a section"
      : scopeMode === "range"
        ? isPdf
          ? `Pages ${rangeStart || "?"}–${rangeEnd || "?"}`
          : `Characters ${rangeStart || "?"}–${rangeEnd || "?"}`
        : "Whole source";
  const selectedStyleName = styleOptions.find((option) => option.value === style)?.title ?? "Recall";
  const reviewHref =
    summary?.cards.length && summary.cards[0]?.targetDeckId
      ? `/review?sourceId=${sourceId}&deckId=${summary.cards[0].targetDeckId}`
      : null;
  const generationDisabled =
    !canGenerate ||
    busy ||
    !validCount ||
    (scopeMode === "section" && (!sectionId || scopedTooLarge)) ||
    (scopeMode === "range" && !validRange);

  return (
    <div className="make-deck-flow">
      <header className="make-deck-flow__header">
        <p><Link to="/library">← Library</Link></p>
        <h1>Set up your cards</h1>
        <p className="wl-muted">Choose what to read and where the drafts should go. You’ll check every card before it can be studied.</p>
      </header>

      <GenerationSteps current="options" />
      {warnings.map((warning) => <p key={warning} className="wl-notice" role="status">{warning}</p>)}

      <div className="generation-layout">
        <section className="generation-main" aria-label="Generation options">
          <Card>
            <div className="generation-panel-heading">
              <h2>Source and destination</h2>
              <p className="wl-muted">Choose the material and deck for these drafts.</p>
            </div>
            <div className="generation-fields">
              <Select label="Source material" value={sourceId} onChange={(event) => chooseSource(event.target.value)}>
                <option value="">Choose a source…</option>
                {readySources.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
              </Select>
              {selectedSource && (
                <p className="generation-source-meta">
                  <StatusPill tone={selectedSource.status === "ready" ? "success" : "neutral"}>{selectedSource.status}</StatusPill>
                  <span className="wl-muted">
                    {isPdf
                      ? `PDF · ${selectedSource.pageCount ?? 0} pages`
                      : `${(selectedSource.contentLength ?? 0).toLocaleString("en-US")} characters`}
                  </span>
                </p>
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
                <div className="generation-fields__wide">
                  <TextInput
                    label="New deck name (optional)"
                    value={deckTitle}
                    onChange={(event) => setDeckTitle(event.target.value)}
                    maxLength={120}
                    hint={selectedSource ? `Defaults to “${selectedSource.title}”.` : "Defaults to the source title."}
                  />
                </div>
              )}
            </div>
            {sources.error && <ErrorMessage>{sources.error}</ErrorMessage>}
            {source.error && <ErrorMessage>{source.error}</ErrorMessage>}
            {source.loading && sourceId && <Loading />}
            {selectedSource && selectedSource.status !== "ready" && (
              <ErrorMessage>{selectedSource.errorMessage ?? "This source is not ready to generate cards."}</ErrorMessage>
            )}
            {sources.data && readySources.length === 0 && (
              <p className="wl-muted">You don’t have a ready source yet. <Link to={`/sources/new${targetDeck !== "new" ? `?deckId=${targetDeck}` : ""}`}>Add source material</Link> first.</p>
            )}
            {!sourceId && (
              <p className="wl-muted">Need to add material? <Link to={`/sources/new${targetDeck !== "new" ? `?deckId=${targetDeck}` : ""}`}>Add a source</Link>.</p>
            )}
          </Card>

          {selectedSource?.status === "ready" && (
            <>
              <Card>
                <div className="generation-panel-heading">
                  <h2>Choose what to read</h2>
                  <p className="wl-muted">
                    {isPdf
                      ? `This PDF has ${selectedSource.pageCount ?? 0} pages. Choose the whole document, a page range${sourceSections.length > 0 ? ", or a detected section" : ""}.`
                      : "Choose the whole source, a text range, or a heading when available."}
                  </p>
                </div>
                {sections.loading && <p className="wl-muted" role="status">Loading source sections…</p>}
                {sections.error && <ErrorMessage>{sections.error}</ErrorMessage>}
                {pages.error && <ErrorMessage>{pages.error}</ErrorMessage>}
                <div className="generation-scope-picker" role="group" aria-label="Source scope">
                  <button
                    type="button"
                    className="generation-choice"
                    aria-pressed={scopeMode === "all"}
                    onClick={() => { setScopeMode("all"); clearResult(); }}
                  >
                    <strong>Whole source</strong>
                    <span>{isPdf ? `${selectedSource.pageCount ?? 0} PDF pages` : `${(selectedSource.contentLength ?? 0).toLocaleString("en-US")} characters`}</span>
                  </button>
                  {sourceSections.length > 0 && (
                    <button
                      type="button"
                      className="generation-choice"
                      aria-pressed={scopeMode === "section"}
                      onClick={() => { setScopeMode("section"); clearResult(); }}
                    >
                      <strong>Section</strong>
                      <span>Use a heading from the source</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="generation-choice"
                    aria-pressed={scopeMode === "range"}
                    onClick={() => { setScopeMode("range"); clearResult(); }}
                  >
                    <strong>{isPdf ? "Page range" : "Text range"}</strong>
                    <span>{isPdf ? "Choose the pages to include" : "Choose the text to include"}</span>
                  </button>
                </div>

                {scopeMode === "section" && (
                  <Select label="Section" value={sectionId} onChange={(event) => { setSectionId(event.target.value); clearResult(); }}>
                    <option value="">Choose a section…</option>
                    {sourceSections.map((section) => (
                      <option key={section.id} value={section.id}>
                        {"— ".repeat(section.level - 1)}{section.title}
                        {section.pageStart ? ` · pages ${section.pageStart}–${section.pageEnd}` : ""}
                        {` · ${section.textLength.toLocaleString("en-US")} chars`}
                        {section.textLength > GENERATION_MAX_SCOPE_CHARS ? " · too long" : ""}
                      </option>
                    ))}
                  </Select>
                )}

                {scopeMode === "range" && (
                  <div className="generation-range">
                    <p className="generation-range__meta wl-muted">
                      {isPdf
                        ? pages.loading
                          ? "Loading page details…"
                          : `Choose an inclusive page range from 1 to ${selectedSource.pageCount ?? 0}.`
                        : `Choose a character range within the ${(selectedSource.contentLength ?? 0).toLocaleString("en-US")} characters of this source.`}
                    </p>
                    <TextInput
                      label={isPdf ? "From page" : "Start character"}
                      type="number"
                      min={isPdf ? 1 : 0}
                      max={isPdf ? selectedSource.pageCount ?? undefined : selectedSource.contentLength ?? undefined}
                      value={rangeStart}
                      onChange={(event) => { setRangeStart(event.target.value); clearResult(); }}
                    />
                    <TextInput
                      label={isPdf ? "To page" : "End character (exclusive)"}
                      type="number"
                      min={1}
                      max={isPdf ? selectedSource.pageCount ?? undefined : selectedSource.contentLength ?? undefined}
                      value={rangeEnd}
                      onChange={(event) => { setRangeEnd(event.target.value); clearResult(); }}
                    />
                  </div>
                )}
                {scopeMode === "range" && !validRange && (
                  <p className="wl-hint" role="status">
                    {isPdf && pageRangeCharacters > GENERATION_MAX_SCOPE_CHARS
                      ? `That range contains about ${pageRangeCharacters.toLocaleString("en-US")} characters. Choose pages totaling no more than ${GENERATION_MAX_SCOPE_CHARS.toLocaleString("en-US")} characters.`
                      : isPdf
                        ? "Enter a valid page range within this PDF."
                        : "Enter a valid character range within this source."}
                  </p>
                )}
                {scopedTooLarge && (
                  <p className="wl-hint" role="status">
                    This section exceeds the {GENERATION_MAX_SCOPE_CHARS.toLocaleString("en-US")} character request limit. Choose a smaller section or range.
                  </p>
                )}
              </Card>

              <Card>
                <div className="generation-panel-heading">
                  <h2>Choose a card style</h2>
                  <p className="wl-muted">Pick the kind of thinking you want to practise.</p>
                </div>
                <div className="generation-style-picker" role="group" aria-label="Card style">
                  {styleOptions.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className="generation-choice"
                      aria-pressed={style === option.value}
                      onClick={() => { setStyle(option.value); clearResult(); }}
                    >
                      <strong>{option.title}</strong>
                      <span>{option.description}</span>
                    </button>
                  ))}
                </div>
                <TextInput
                  label="Maximum cards"
                  type="number"
                  min={1}
                  max={12}
                  value={count}
                  onChange={(event) => { setCount(event.target.value); clearResult(); }}
                  hint="A total limit across every source part, from 1 to 12."
                />
                {!validCount && <p className="wl-hint" role="status">Enter a total from 1 to 12.</p>}
                <p className="wl-muted">
                  Cards are checked for repeated questions and wait for your review before they can be studied.
                  Each part reads up to {GENERATION_MAX_SCOPE_CHARS.toLocaleString("en-US")} characters; very long sources are sampled across up to 4 parts.
                </p>
              </Card>
            </>
          )}
        </section>

        <aside className="generation-layout__aside" aria-label="Generation summary">
          <Card>
            <div className="generation-summary">
              <div className="generation-panel-heading">
                <h2>Your deck setup</h2>
                <p className="wl-muted">Check the destination and scope before you generate.</p>
              </div>
              <dl className="generation-summary__list">
                <div className="generation-summary__item">
                  <dt>Source</dt>
                  <dd>{selectedSource?.title ?? "Choose a source"}</dd>
                </div>
                <div className="generation-summary__item">
                  <dt>Destination deck</dt>
                  <dd>{selectedDeckName}</dd>
                </div>
                <div className="generation-summary__item">
                  <dt>Coverage</dt>
                  <dd>{scopeSummary}</dd>
                </div>
                <div className="generation-summary__item">
                  <dt>Card style and limit</dt>
                  <dd>{selectedStyleName} · up to {validCount ? requestedCount : "—"}</dd>
                </div>
              </dl>
              <p className="generation-summary__note">Generated cards are drafts. You’ll review them before they can be studied.</p>
              {me.data && !me.data.aiUsage.configured && (
                <p className="wl-hint">AI generation is not configured on this server.</p>
              )}
              {me.error && <ErrorMessage>{me.error}</ErrorMessage>}
              <Button
                className="generation-summary__button"
                disabled={generationDisabled}
                onClick={() => void generate()}
              >
                {busy ? "Generating…" : "Generate cards for review"}
              </Button>
              {busy && <p className="wl-muted" role="status">Generating from your selected material. This may take a little while.</p>}
              {error && <ErrorMessage>{error}</ErrorMessage>}
            </div>
          </Card>
        </aside>
      </div>

      {summary && (
        <Card className="generation-result">
          <div className="generation-panel-heading">
            <h2>{summary.failedParts.length > 0 ? "Generation partly complete" : "Generation complete"}</h2>
            <p role="status">
              {summary.cards.length} of {summary.requestedCount} requested cards created from {summary.candidatesReturned} suggestions.
            </p>
          </div>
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
