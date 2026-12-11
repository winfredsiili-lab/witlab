import { useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { EmptyState, ErrorMessage, Loading } from "../components/feedback/Feedback";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { StatusPill } from "../components/ui/StatusPill";
import { useAsync } from "../hooks/useAsync";
import { api } from "../services/api";
import { messageOf } from "../services/apiClient";

export function SourcePage() {
  const { sourceId = "" } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const location = useLocation();
  const [actionError, setActionError] = useState<string | null>(null);
  const warnings = (location.state as { warnings?: string[] } | null)?.warnings ?? [];
  const source = useAsync(() => api.getSource(sourceId), [sourceId]);
  const drafts = useAsync(() => api.listDrafts(sourceId), [sourceId]);
  const jobs = useAsync(() => api.generations(sourceId), [sourceId]);
  const itemTitle = source.data?.title ?? "source";

  if (source.loading && !source.data) return <Loading />;
  if (source.error) return <ErrorMessage>{source.error}</ErrorMessage>;
  const item = source.data;
  if (!item) return null;

  async function remove() {
    if (!window.confirm(`Delete "${itemTitle}"? Cards made from it are kept, with their quoted passages.`)) return;
    setActionError(null);
    try {
      await api.deleteSource(sourceId);
      navigate("/library");
    } catch (err) {
      setActionError(messageOf(err));
    }
  }

  const generateHref = `/generate?sourceId=${sourceId}${params.get("deckId") ? `&deckId=${params.get("deckId")}` : ""}`;

  return (
    <div className="stack">
      <p><Link to="/library">← Library</Link></p>
      <div className="row-between">
        <h1>{item.title}</h1>
        <Button variant="danger" onClick={() => void remove()}>Delete source</Button>
      </div>
      {actionError && <ErrorMessage>{actionError}</ErrorMessage>}

      <Card>
        <div className="row">
          <StatusPill tone={item.status === "ready" ? "success" : item.status === "failed" ? "error" : "neutral"}>{item.status}</StatusPill>
          <span className="wl-muted">
            {item.sourceType === "pdf" ? `PDF${item.pageCount ? `, ${item.pageCount} pages` : ""}${item.originalFilename ? `, ${item.originalFilename}` : ""}` : "Pasted text"}
            {item.contentLength !== null ? `, ${item.contentLength.toLocaleString("en-US")} characters` : ""}
          </span>
        </div>
        {item.status === "failed" && <ErrorMessage>{item.errorMessage ?? "This source could not be imported."}</ErrorMessage>}
        {warnings.map((warning) => <p key={warning} className="wl-muted" role="status">Note: {warning}</p>)}
      </Card>

      {item.status === "ready" && (
        <Card>
          <h2>Generate cards</h2>
          <p className="wl-muted">Choose the destination deck and generation options in the shared card-generation flow.</p>
          <div className="row">
            <Button onClick={() => navigate(generateHref)}>Generate cards</Button>
            <Link to={`/sources/new${params.get("deckId") ? `?deckId=${params.get("deckId")}` : ""}`}>Add another source</Link>
          </div>
        </Card>
      )}

      <Card>
        <h2>Drafts waiting for review</h2>
        {drafts.loading && !drafts.data && <Loading />}
        {drafts.error && <ErrorMessage>{drafts.error}</ErrorMessage>}
        {drafts.data?.items.length ? (
          <>
            <p>{drafts.data.items.length} draft{drafts.data.items.length === 1 ? "" : "s"} from this source are waiting for your review.</p>
            <Link to={`/review?sourceId=${sourceId}`}>Review drafts</Link>
          </>
        ) : (
          <EmptyState title="No drafts">Generate cards from this source, then review them here.</EmptyState>
        )}
      </Card>

      {jobs.data && jobs.data.items.length > 0 && (
        <Card>
          <h2>Generation history</h2>
          <ul className="list">
            {jobs.data.items.map((job) => (
              <li key={job.id} className="list-item">
                <span>{new Date(job.createdAt).toLocaleString()}</span>
                <span className="row">
                  <StatusPill tone={job.status === "succeeded" ? "success" : job.status === "failed" ? "error" : "neutral"}>{job.status}</StatusPill>
                  <span className="wl-muted">{job.status === "failed" ? job.errorMessage : `${job.draftsCreated} drafts`}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
