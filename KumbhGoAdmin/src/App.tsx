import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  CircleUserRound,
  ContactRound,
  Gauge,
  History,
  LogOut,
  Megaphone,
  Menu,
  RefreshCw,
  ReceiptIndianRupee,
  ShieldCheck,
  ShoppingBag,
  TicketCheck,
  UsersRound,
  X,
} from "lucide-react";
import {
  developmentLogin,
  login,
  logout,
  request,
  requestBlob,
  restoreSession,
} from "./api";
import type { AdminUser, RecordItem } from "./types";

type Page =
  | "dashboard"
  | "users"
  | "businesses"
  | "partners"
  | "orders"
  | "bookings"
  | "payments"
  | "updates"
  | "emergency"
  | "audit";
type DashboardData = Record<string, number>;

const NAV: { id: Page; label: string; icon: typeof Gauge }[] = [
  { id: "dashboard", label: "Command centre", icon: Gauge },
  { id: "users", label: "Users", icon: UsersRound },
  { id: "businesses", label: "Businesses", icon: Building2 },
  { id: "partners", label: "Partner review", icon: ShieldCheck },
  { id: "orders", label: "Restaurant orders", icon: ShoppingBag },
  { id: "bookings", label: "Bookings", icon: TicketCheck },
  { id: "payments", label: "Payments", icon: ReceiptIndianRupee },
  { id: "updates", label: "Kumbh updates", icon: Megaphone },
  { id: "emergency", label: "Emergency contacts", icon: ContactRound },
  { id: "audit", label: "Audit log", icon: History },
];

function errorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Something went wrong. Please retry.";
}

function Login({ onSuccess }: { onSuccess: (user: AdminUser) => void }) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      // Development keeps the real login implementation above intact while
      // using a localhost-only backend session shortcut.
      onSuccess(
        import.meta.env.DEV
          ? await developmentLogin()
          : await login(phone.trim(), password),
      );
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login-shell">
      <section className="login-story">
        <div className="brand-mark">कुं</div>
        <p className="eyebrow">KUMBHGO OPERATIONS</p>
        <h1>One calm place to run the pilgrimage ecosystem.</h1>
        <p>
          Review partners, protect visitors and keep every verified service
          accountable.
        </p>
        <div className="story-grid">
          <span>Secure</span>
          <span>Auditable</span>
          <span>Live</span>
        </div>
      </section>
      <form className="login-card" onSubmit={submit}>
        <div className="icon-orb">
          <ShieldCheck />
        </div>
        <p className="eyebrow">RESTRICTED ACCESS</p>
        <h2>Admin sign in</h2>
        <p className="muted">
          {import.meta.env.DEV
            ? "Development mode uses the first active local administrator."
            : "Use an approved admin or super-admin account."}
        </p>
        {!import.meta.env.DEV && (
          <>
            <label>
              Phone number
              <input
                autoComplete="username"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
            </label>
            <label>
              Password
              <input
                autoComplete="current-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
          </>
        )}
        {error && (
          <div className="notice error">
            <AlertTriangle />
            {error}
          </div>
        )}
        <button className="primary" disabled={busy}>
          {busy
            ? "Signing in…"
            : import.meta.env.DEV
              ? "Continue in development"
              : "Enter control centre"}
        </button>
      </form>
    </main>
  );
}

function Status({ value }: { value: unknown }) {
  const text = String(value || "unknown");
  return (
    <span className={`status ${text.toLowerCase()}`}>
      {text.replaceAll("_", " ")}
    </span>
  );
}

function LoadState({
  busy,
  error,
  retry,
}: {
  busy: boolean;
  error: string;
  retry: () => void;
}) {
  if (busy)
    return (
      <div className="empty">
        <RefreshCw className="spin" /> Loading verified data…
      </div>
    );
  if (error)
    return (
      <div className="notice error">
        <AlertTriangle />
        {error}
        <button className="text-button" onClick={retry}>
          Retry
        </button>
      </div>
    );
  return null;
}

function Dashboard() {
  const [data, setData] = useState<DashboardData>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setData((await request<DashboardData>("/admin/dashboard")).data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const cards = [
    ["users", "Registered users"],
    ["businesses", "Businesses"],
    ["pending_approvals", "Awaiting review"],
    ["bookings", "Bookings"],
    ["restaurants", "Restaurants"],
    ["hotels", "Hotels"],
    ["parking", "Parking"],
    ["drivers", "Drivers"],
  ];
  return (
    <>
      <PageTitle
        eyebrow="TODAY AT A GLANCE"
        title="Command centre"
        action={
          <button className="secondary" onClick={load}>
            <RefreshCw />
            Refresh
          </button>
        }
      />
      <LoadState busy={busy} error={error} retry={load} />
      {!busy && !error && (
        <div className="metrics">
          {cards.map(([key, label], index) => (
            <article
              className={index === 2 ? "metric attention" : "metric"}
              key={key}
            >
              <span>{label}</span>
              <strong>{data[key] ?? 0}</strong>
              <small>
                {index === 2 && (data[key] ?? 0) > 0
                  ? "Needs action"
                  : "Current total"}
              </small>
            </article>
          ))}
        </div>
      )}
      <section className="panel welcome-panel">
        <div>
          <p className="eyebrow">OPERATIONS PRINCIPLE</p>
          <h3>Verify first. Act with context.</h3>
          <p className="muted">
            Every approval and status change is enforced by the KumbhGo API and
            recorded in the backend audit trail.
          </p>
        </div>
        <CheckCircle2 />
      </section>
    </>
  );
}

function PageTitle({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="page-title">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
      </div>
      {action}
    </header>
  );
}

function Businesses() {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [acting, setActing] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request<RecordItem[]>(
        `/admin/businesses?page=${page}&limit=25`,
      );
      setItems(result.data);
      setPages(result.pagination?.total_pages || 1);
      setTotal(result.pagination?.total || result.data.length);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [page]);
  useEffect(() => {
    void load();
  }, [load]);
  async function change(
    item: RecordItem,
    action: "approve" | "reject" | "suspend",
  ) {
    if (
      !window.confirm(
        `${action[0].toUpperCase() + action.slice(1)} ${String(item.name || "this business")}?`,
      )
    )
      return;
    setActing(item.id);
    setError("");
    try {
      await request(`/admin/businesses/${item.id}/${action}`, {
        method: "POST",
      });
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setActing("");
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="SERVICE GOVERNANCE"
        title="Businesses"
        action={
          <button className="secondary" onClick={load}>
            <RefreshCw />
            Refresh
          </button>
        }
      />
      <LoadState busy={busy} error={error} retry={load} />
      {!busy && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Business</th>
                <th>Type</th>
                <th>Owner</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{String(item.name || "Unnamed")}</strong>
                    <small>{String(item.id)}</small>
                  </td>
                  <td>{String(item.business_type || item.type || "—")}</td>
                  <td>{String(item.owner_name || item.owner_id || "—")}</td>
                  <td>
                    <Status value={item.status} />
                  </td>
                  <td className="actions">
                    <button
                      disabled={
                        acting === item.id || item.status === "approved"
                      }
                      onClick={() => change(item, "approve")}
                    >
                      Approve
                    </button>
                    <button
                      disabled={acting === item.id}
                      onClick={() => change(item, "reject")}
                    >
                      Reject
                    </button>
                    <button
                      className="danger"
                      disabled={acting === item.id}
                      onClick={() => change(item, "suspend")}
                    >
                      Suspend
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!items.length && <div className="empty">No businesses found.</div>}
          <Pager page={page} pages={pages} total={total} onPage={setPage} />
        </div>
      )}
    </>
  );
}

const TRANSITIONS: Record<string, string[]> = {
  PENDING: ["UNDER_REVIEW", "APPROVED", "REJECTED", "RESUBMISSION_REQUIRED"],
  UNDER_REVIEW: ["APPROVED", "REJECTED", "RESUBMISSION_REQUIRED"],
  APPROVED: ["SUSPENDED", "RESUBMISSION_REQUIRED"],
  SUSPENDED: ["APPROVED", "RESUBMISSION_REQUIRED"],
};
function Partners() {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<RecordItem | null>(null);
  const [note, setNote] = useState("");
  const [reviewError, setReviewError] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request<RecordItem[]>(
        `/admin/partners?page=${page}&limit=24`,
      );
      setItems(result.data);
      setPages(result.pagination?.total_pages || 1);
      setTotal(result.pagination?.total || result.data.length);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [page]);
  useEffect(() => {
    void load();
  }, [load]);
  async function review(status: string) {
    if (!selected) return;
    if (
      ["REJECTED", "RESUBMISSION_REQUIRED", "SUSPENDED"].includes(status) &&
      !note.trim()
    ) {
      setReviewError("A review note is required for this action.");
      return;
    }
    setBusy(true);
    setReviewError("");
    try {
      await request(`/admin/partners/${selected.id}/verification`, {
        method: "POST",
        body: JSON.stringify({ status, note: note.trim() }),
      });
      setSelected(null);
      setNote("");
      await load();
    } catch (e) {
      setReviewError(errorMessage(e));
      setBusy(false);
    }
  }
  async function previewDocument(uploadId: string) {
    setReviewError("");
    try {
      const blob = await requestBlob(
        `/uploads/${encodeURIComponent(uploadId)}`,
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (reason) {
      setReviewError(errorMessage(reason));
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="TRUST & SAFETY"
        title="Partner verification"
        action={
          <button className="secondary" onClick={load}>
            <RefreshCw />
            Refresh
          </button>
        }
      />
      <LoadState busy={busy && !items.length} error={error} retry={load} />
      <div className="card-grid">
        {items.map((item) => (
          <button
            className="partner-card"
            key={item.id}
            onClick={() => {
              setSelected(item);
              setNote(String(item.review_note || ""));
              setReviewError("");
            }}
          >
            <div>
              <Status value={item.verification_status} />
              <span className="type">
                {String(item.partner_type || "").replaceAll("_", " ")}
              </span>
            </div>
            <h3>
              {String(
                (item.common as Record<string, unknown>)?.business_name ||
                  (item.common as Record<string, unknown>)?.name ||
                  "Partner application",
              )}
            </h3>
            <p>
              {String(
                (item.common as Record<string, unknown>)?.city ||
                  "Location not provided",
              )}
            </p>
            <small>
              Updated{" "}
              {item.updated_at
                ? new Date(String(item.updated_at)).toLocaleString("en-IN")
                : "—"}
            </small>
          </button>
        ))}
      </div>
      {!busy && !error && (
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      )}
      {!busy && !items.length && !error && (
        <div className="empty">No partner applications found.</div>
      )}
      {selected && (
        <div
          className="modal-backdrop"
          role="presentation"
          onMouseDown={() => setSelected(null)}
        >
          <section
            className="modal"
            role="dialog"
            aria-modal="true"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button className="close" onClick={() => setSelected(null)}>
              <X />
            </button>
            <p className="eyebrow">PARTNER REVIEW</p>
            <h2>{String(selected.partner_type || "").replaceAll("_", " ")}</h2>
            <Status value={selected.verification_status} />
            <pre>
              {JSON.stringify(
                {
                  common: selected.common,
                  details: selected.details,
                  operations: selected.operations,
                },
                null,
                2,
              )}
            </pre>
            <div>
              <p className="eyebrow">SUBMITTED DOCUMENTS</p>
              {Array.isArray(selected.documents) &&
              selected.documents.length ? (
                <div className="document-list">
                  {selected.documents.map((document, index) => {
                    const record = document as Record<string, unknown>;
                    return (
                      <button
                        className="secondary"
                        key={String(record.upload_id || index)}
                        onClick={() =>
                          void previewDocument(String(record.upload_id))
                        }
                      >
                        {String(record.document_type || "Document").replaceAll(
                          "_",
                          " ",
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="notice error">
                  <AlertTriangle />
                  No documents were submitted.
                </div>
              )}
            </div>
            <label>
              Review note
              <textarea
                rows={4}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Required when rejecting, suspending or requesting changes"
              />
            </label>
            {reviewError && (
              <div className="notice error">
                <AlertTriangle />
                {reviewError}
              </div>
            )}
            <div className="modal-actions">
              {(TRANSITIONS[String(selected.verification_status)] || []).map(
                (status) => (
                  <button
                    className={status === "APPROVED" ? "primary" : "secondary"}
                    key={status}
                    onClick={() => review(status)}
                    disabled={busy}
                  >
                    {status.replaceAll("_", " ")}
                  </button>
                ),
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function ContentList({ kind }: { kind: "updates" | "emergency" }) {
  const isUpdates = kind === "updates";
  const [items, setItems] = useState<RecordItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request<RecordItem[]>(
        `${isUpdates ? "/admin/kumbh/updates" : "/admin/emergency"}?page=${page}&limit=24`,
      );
      setItems(result.data);
      setPages(result.pagination?.total_pages || 1);
      setTotal(result.pagination?.total || result.data.length);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }, [isUpdates, page]);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = Object.fromEntries(form.entries());
    setBusy(true);
    setError("");
    try {
      await request(
        editing
          ? `${isUpdates ? "/admin/kumbh/updates" : "/admin/emergency"}/${editing.id}`
          : isUpdates
            ? "/admin/kumbh/updates"
            : "/admin/emergency",
        {
          method: editing ? "PATCH" : "POST",
          body: JSON.stringify(body),
        },
      );
      setOpen(false);
      setEditing(null);
      await load();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  }
  async function remove(item: RecordItem) {
    if (
      !window.confirm(
        `Delete ${String(item.title || item.name || "this record")}?`,
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await request(
        `${isUpdates ? "/admin/kumbh/updates" : "/admin/emergency"}/${item.id}`,
        { method: "DELETE" },
      );
      await load();
    } catch (reason) {
      setError(errorMessage(reason));
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow={isUpdates ? "PUBLIC INFORMATION" : "VISITOR SAFETY"}
        title={isUpdates ? "Kumbh updates" : "Emergency contacts"}
        action={
          <button
            className="primary"
            onClick={() => {
              setEditing(null);
              setOpen(true);
            }}
          >
            Add {isUpdates ? "update" : "contact"}
          </button>
        }
      />
      <LoadState busy={busy && !items.length} error={error} retry={load} />
      <div className="card-grid">
        {items.map((item) => (
          <article className="content-card" key={item.id}>
            <Status value={item.priority || item.category} />
            <h3>{String(item.title || item.name || "Untitled")}</h3>
            <p>{String(item.description || item.address || "")}</p>
            <small>{String(item.source || item.phone || "")}</small>
            <div className="content-actions">
              <button
                className="secondary compact"
                onClick={() => {
                  setEditing(item);
                  setOpen(true);
                }}
              >
                Edit
              </button>
              <button
                className="danger compact"
                onClick={() => void remove(item)}
              >
                Delete
              </button>
            </div>
          </article>
        ))}
      </div>
      {!busy && !error && (
        <Pager page={page} pages={pages} total={total} onPage={setPage} />
      )}
      {open && (
        <div className="modal-backdrop">
          <form className="modal" onSubmit={create}>
            <button
              type="button"
              className="close"
              onClick={() => {
                setOpen(false);
                setEditing(null);
              }}
            >
              <X />
            </button>
            <p className="eyebrow">
              {editing ? "EDIT RECORD" : "CREATE & PUBLISH"}
            </p>
            <h2>
              {editing ? "Edit" : "New"}{" "}
              {isUpdates ? "Kumbh update" : "emergency contact"}
            </h2>
            <label>
              {isUpdates ? "Title" : "Name"}
              <input
                name={isUpdates ? "title" : "name"}
                defaultValue={String(
                  editing?.[isUpdates ? "title" : "name"] || "",
                )}
                required
              />
            </label>
            <label>
              Category
              <input
                name="category"
                defaultValue={String(editing?.category || "")}
                required
              />
            </label>
            {isUpdates ? (
              <>
                <label>
                  Description
                  <textarea
                    name="description"
                    rows={5}
                    defaultValue={String(editing?.description || "")}
                    required
                  />
                </label>
                <label>
                  Source
                  <input
                    name="source"
                    defaultValue={String(editing?.source || "")}
                    required
                  />
                </label>
                <label>
                  Priority
                  <select
                    name="priority"
                    defaultValue={String(editing?.priority || "normal")}
                  >
                    <option>normal</option>
                    <option>high</option>
                    <option>critical</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label>
                  Phone
                  <input
                    name="phone"
                    defaultValue={String(editing?.phone || "")}
                    required
                  />
                </label>
                <label>
                  Address
                  <input
                    name="address"
                    defaultValue={String(editing?.address || "")}
                  />
                </label>
                <label>
                  Description
                  <textarea
                    name="description"
                    rows={4}
                    defaultValue={String(editing?.description || "")}
                  />
                </label>
              </>
            )}
            <button className="primary" disabled={busy}>
              {editing ? "Save changes" : "Publish"}
            </button>
          </form>
        </div>
      )}
    </>
  );
}

function Pager({
  page,
  pages,
  total,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (page: number) => void;
}) {
  return (
    <div className="pager">
      <span>{total.toLocaleString("en-IN")} records</span>
      <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
        Previous
      </button>
      <strong>
        {page} / {Math.max(pages, 1)}
      </strong>
      <button disabled={page >= pages} onClick={() => onPage(page + 1)}>
        Next
      </button>
    </div>
  );
}

function OperationsPage({
  eyebrow,
  title,
  endpoint,
  columns,
}: {
  eyebrow: string;
  title: string;
  endpoint: string;
  columns: { label: string; value: (item: RecordItem) => React.ReactNode }[];
}) {
  const [items, setItems] = useState<RecordItem[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await request<RecordItem[]>(
        `${endpoint}?page=${page}&limit=25`,
      );
      setItems(result.data);
      setPages(result.pagination?.total_pages || 1);
      setTotal(result.pagination?.total || result.data.length);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }, [endpoint, page]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <>
      <PageTitle
        eyebrow={eyebrow}
        title={title}
        action={
          <button className="secondary" onClick={load}>
            <RefreshCw />
            Refresh
          </button>
        }
      />
      <LoadState busy={busy} error={error} retry={load} />
      {!busy && !error && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column.label}>{column.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  {columns.map((column) => (
                    <td key={column.label}>{column.value(item)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!items.length && <div className="empty">No records found.</div>}
          <Pager page={page} pages={pages} total={total} onPage={setPage} />
        </div>
      )}
    </>
  );
}

function Users() {
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const update = async (item: RecordItem) => {
    const activate = item.is_active !== true;
    if (
      !window.confirm(
        `${activate ? "Reactivate" : "Suspend"} ${String(item.name)}?`,
      )
    )
      return;
    setError("");
    try {
      await request(`/admin/users/${item.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: activate }),
      });
      setVersion((value) => value + 1);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  };
  return (
    <>
      {error && (
        <div className="notice error">
          <AlertTriangle />
          {error}
        </div>
      )}
      <OperationsPage
        key={version}
        eyebrow="ACCOUNT GOVERNANCE"
        title="Users"
        endpoint="/admin/users"
        columns={[
          {
            label: "User",
            value: (item) => (
              <>
                <strong>{String(item.name || "Unnamed")}</strong>
                <small>{String(item.phone || "")}</small>
              </>
            ),
          },
          { label: "Role", value: (item) => <Status value={item.role} /> },
          { label: "Email", value: (item) => String(item.email || "—") },
          {
            label: "Status",
            value: (item) => (
              <Status value={item.is_active ? "active" : "suspended"} />
            ),
          },
          {
            label: "Action",
            value: (item) => (
              <button
                className={item.is_active ? "danger compact" : "compact"}
                onClick={() => void update(item)}
              >
                {item.is_active ? "Suspend" : "Reactivate"}
              </button>
            ),
          },
        ]}
      />
    </>
  );
}

function Shell({ user, onLogout }: { user: AdminUser; onLogout: () => void }) {
  const initial = (location.hash.replace("#/", "") || "dashboard") as Page;
  const [page, setPage] = useState<Page>(
    NAV.some((n) => n.id === initial) ? initial : "dashboard",
  );
  const [menu, setMenu] = useState(false);
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  useEffect(() => {
    const syncPage = () => {
      const next = (window.location.hash.replace("#/", "") ||
        "dashboard") as Page;
      if (NAV.some((item) => item.id === next)) setPage(next);
    };
    window.addEventListener("popstate", syncPage);
    window.addEventListener("hashchange", syncPage);
    return () => {
      window.removeEventListener("popstate", syncPage);
      window.removeEventListener("hashchange", syncPage);
    };
  }, []);
  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        await request("/admin/health");
        if (active) setApiOnline(true);
      } catch {
        if (active) setApiOnline(false);
      }
    };
    void check();
    const timer = window.setInterval(check, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);
  const content = useMemo(
    () =>
      page === "dashboard" ? (
        <Dashboard />
      ) : page === "users" ? (
        <Users />
      ) : page === "businesses" ? (
        <Businesses />
      ) : page === "partners" ? (
        <Partners />
      ) : page === "orders" ? (
        <OperationsPage
          eyebrow="FOOD OPERATIONS"
          title="Restaurant orders"
          endpoint="/admin/restaurant-orders"
          columns={[
            {
              label: "Order",
              value: (item) => (
                <>
                  <strong>
                    {String(item.restaurant_name || "Restaurant")}
                  </strong>
                  <small>{item.id}</small>
                </>
              ),
            },
            {
              label: "Status",
              value: (item) => <Status value={item.status} />,
            },
            {
              label: "Payment",
              value: (item) => <Status value={item.payment_status} />,
            },
            {
              label: "Total",
              value: (item) =>
                `₹${Number(item.total_rupees || 0).toLocaleString("en-IN")}`,
            },
            {
              label: "Created",
              value: (item) =>
                item.created_at
                  ? new Date(String(item.created_at)).toLocaleString("en-IN")
                  : "—",
            },
          ]}
        />
      ) : page === "bookings" ? (
        <OperationsPage
          eyebrow="RESERVATIONS"
          title="Bookings"
          endpoint="/admin/bookings"
          columns={[
            {
              label: "Booking",
              value: (item) => (
                <>
                  <strong>
                    {String(item.name || item.service_type || "Booking")}
                  </strong>
                  <small>{item.id}</small>
                </>
              ),
            },
            {
              label: "Service",
              value: (item) => String(item.service_type || "—"),
            },
            {
              label: "Status",
              value: (item) => (
                <Status value={item.status || item.ride_status} />
              ),
            },
            {
              label: "Start",
              value: (item) =>
                item.start_time
                  ? new Date(String(item.start_time)).toLocaleString("en-IN")
                  : "—",
            },
          ]}
        />
      ) : page === "payments" ? (
        <OperationsPage
          eyebrow="FINANCIAL VISIBILITY"
          title="Payments"
          endpoint="/admin/payments"
          columns={[
            {
              label: "Payment",
              value: (item) => (
                <>
                  <strong>
                    {String(item.provider_payment_id || "Awaiting provider")}
                  </strong>
                  <small>{item.id}</small>
                </>
              ),
            },
            {
              label: "Order",
              value: (item) => String(item.restaurant_order_id || "—"),
            },
            {
              label: "Status",
              value: (item) => <Status value={item.status} />,
            },
            {
              label: "Amount",
              value: (item) =>
                `₹${(Number(item.amount_minor || 0) / 100).toLocaleString("en-IN")}`,
            },
          ]}
        />
      ) : page === "updates" ? (
        <ContentList kind="updates" />
      ) : page === "emergency" ? (
        <ContentList kind="emergency" />
      ) : (
        <OperationsPage
          eyebrow="ACCOUNTABILITY"
          title="Audit log"
          endpoint="/admin/audit-events"
          columns={[
            {
              label: "Administrator",
              value: (item) => String(item.actor_name || "Unknown"),
            },
            { label: "Action", value: (item) => String(item.action || "—") },
            {
              label: "Resource",
              value: (item) => String(item.resource_id || "—"),
            },
            {
              label: "Request",
              value: (item) => <small>{String(item.request_id || "—")}</small>,
            },
            {
              label: "Time",
              value: (item) =>
                item.created_at
                  ? new Date(String(item.created_at)).toLocaleString("en-IN")
                  : "—",
            },
          ]}
        />
      ),
    [page],
  );
  function navigate(next: Page) {
    window.history.pushState(null, "", `#/${next}`);
    setPage(next);
    setMenu(false);
  }
  return (
    <div className="app-shell">
      <aside className={menu ? "sidebar open" : "sidebar"}>
        <div className="brand">
          <span>कुं</span>
          <div>
            <strong>KumbhGo</strong>
            <small>Control</small>
          </div>
        </div>
        <nav>
          {NAV.map((item) => (
            <button
              className={page === item.id ? "active" : ""}
              key={item.id}
              onClick={() => navigate(item.id)}
            >
              <item.icon />
              {item.label}
            </button>
          ))}
        </nav>
        <div className="admin-user">
          <CircleUserRound />
          <div>
            <strong>{user.name}</strong>
            <small>{user.role.replace("_", " ")}</small>
          </div>
          <button title="Sign out" onClick={onLogout}>
            <LogOut />
          </button>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <button className="menu-button" onClick={() => setMenu((v) => !v)}>
            <Menu />
          </button>
          <div>
            <span
              className={`pulse ${apiOnline === false ? "offline" : apiOnline === null ? "checking" : ""}`}
            />
            {apiOnline === null
              ? "Checking API"
              : apiOnline
                ? "API connected"
                : "API offline"}
          </div>
          <span>
            {new Date().toLocaleDateString("en-IN", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
          </span>
        </header>
        <main className="content">{content}</main>
      </div>
      {menu && (
        <button
          className="scrim"
          onClick={() => setMenu(false)}
          aria-label="Close menu"
        />
      )}
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    restoreSession()
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);
  if (loading)
    return (
      <div className="boot">
        <div className="brand-mark">कुं</div>
        <RefreshCw className="spin" /> Restoring secure session…
      </div>
    );
  if (!user) return <Login onSuccess={setUser} />;
  return (
    <Shell
      user={user}
      onLogout={() => {
        void logout().finally(() => setUser(null));
      }}
    />
  );
}
