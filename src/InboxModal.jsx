import React, { useEffect } from "react";

function formatTimestamp(iso) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function InboxModal({
  open,
  messages,
  unreadCount,
  loading,
  error,
  onClose,
  onToggleRead,
  onMarkAllRead,
  onDelete,
  onRefresh,
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="cc-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="inbox-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="cc-modal inbox-modal">
        <div className="cc-header">
          <div className="cc-brand">
            <div className="cc-icon-badge" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
            </div>
            <div>
              <h2 id="inbox-title">Inbox</h2>
              <p className="cc-subtitle">
                {unreadCount > 0 ? `${unreadCount} UNREAD MESSAGE${unreadCount === 1 ? "" : "S"}` : "ALL CAUGHT UP"}
              </p>
            </div>
          </div>
          <div className="inbox-header-actions">
            {unreadCount > 0 && (
              <button type="button" className="cc-chip-btn" onClick={onMarkAllRead}>
                MARK ALL READ
              </button>
            )}
            <button type="button" className="cc-chip-btn" onClick={onRefresh} disabled={loading}>
              {loading ? "SYNCING..." : "REFRESH"}
            </button>
            <button type="button" className="cc-close" onClick={onClose} aria-label="Close Inbox">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        <div className="cc-body">
          {error && <p className="cc-error" role="alert">{error}</p>}
          {loading && messages.length === 0 && (
            <p className="inbox-empty">Loading messages...</p>
          )}
          {!loading && messages.length === 0 && !error && (
            <p className="inbox-empty">No messages yet. Submissions from your Broadcast form will appear here.</p>
          )}
          {messages.map((item) => (
            <article key={item.id} className={item.read ? "inbox-item" : "inbox-item is-unread"}>
              <div className="inbox-item-top">
                <div>
                  <strong>{item.name}</strong>
                  <a href={`mailto:${item.email}`}>{item.email}</a>
                </div>
                <span className="inbox-date">{formatTimestamp(item.createdAt)}</span>
              </div>
              <p className="inbox-message">{item.message}</p>
              <div className="inbox-item-actions">
                <a
                  className="cc-chip-btn"
                  href={`mailto:${item.email}?subject=${encodeURIComponent("Re: Your portfolio message")}`}
                >
                  REPLY
                </a>
                <button
                  type="button"
                  className="cc-chip-btn"
                  onClick={() => onToggleRead(item.id, !item.read)}
                >
                  {item.read ? "MARK UNREAD" : "MARK READ"}
                </button>
                <button
                  type="button"
                  className="cc-remove"
                  onClick={() => onDelete(item.id)}
                >
                  DELETE
                </button>
              </div>
            </article>
          ))}
        </div>

        <div className="cc-footer inbox-footer">
          <button type="button" className="cc-btn-cancel" onClick={onClose}>
            CLOSE
          </button>
        </div>
      </div>
    </div>
  );
}
