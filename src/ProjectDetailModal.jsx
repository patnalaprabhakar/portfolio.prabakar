import React, { useEffect, useState } from "react";
import PortfolioMedia from "./PortfolioMedia.jsx";

export default function ProjectDetailModal({
  open,
  project,
  categoryName = "",
  isAdmin = false,
  onClose,
  onCurate,
  ProjectVisual,
}) {
  const [fullMediaOpen, setFullMediaOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setFullMediaOpen(false);
      return;
    }
    setFullMediaOpen(false);
  }, [open, project?.imageUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      if (fullMediaOpen) {
        setFullMediaOpen(false);
        return;
      }
      onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, fullMediaOpen, onClose]);

  if (!open || !project) return null;

  const badgeLabel = (project.type || categoryName || "PROJECT").toUpperCase();
  const hasLink = Boolean(project.linkUrl);
  const isVideo = Boolean(project.imageUrl) && project.mediaType === "video";
  const isImage = Boolean(project.imageUrl) && project.mediaType !== "video";

  return (
    <div
      className="cc-backdrop pd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pd-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="pd-modal">
        <div
          className={project.imageUrl ? "pd-hero is-expandable" : "pd-hero"}
          onClick={project.imageUrl ? () => setFullMediaOpen(true) : undefined}
        >
          {isVideo ? (
            <PortfolioMedia
              as="video"
              src={project.imageUrl}
              muted
              playsInline
              preload="metadata"
              className="pd-hero-img"
            />
          ) : isImage ? (
            <PortfolioMedia src={project.imageUrl} alt={project.title} className="pd-hero-img" />
          ) : ProjectVisual ? (
            <div className="pd-hero-visual">
              <ProjectVisual variant={project.visual} />
            </div>
          ) : null}
          <div className="pd-hero-scrim" aria-hidden="true" />

          <div
            className="pd-top-actions"
            onClick={(event) => event.stopPropagation()}
          >
            {isAdmin && onCurate && (
              <button
                type="button"
                className="archive-btn-curate"
                onClick={() => {
                  onClose();
                  onCurate();
                }}
              >
                CURATE
              </button>
            )}
            <button
              type="button"
              className="pd-close"
              onClick={onClose}
              aria-label="Close project details"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="pd-hero-copy">
            <span className="pd-badge">{badgeLabel}</span>
            <h2 id="pd-title">{project.title}</h2>
            {project.imageUrl && (
              <button
                type="button"
                className={isVideo ? "pd-full-image-btn is-video-btn" : "pd-full-image-btn"}
                onClick={(event) => {
                  event.stopPropagation();
                  setFullMediaOpen(true);
                }}
              >
                {isVideo ? "▶ WATCH FULL VIDEO" : "VIEW FULL IMAGE"}
              </button>
            )}
          </div>
        </div>

        <div className="pd-body">
          <div className="pd-left">
            <p className="pd-label is-blue">THE NARRATIVE</p>
            <p className="pd-narrative">{project.description}</p>

            {project.executionDetails && (
              <>
                <div className="pd-divider" />
                <p className="pd-label">EXECUTION DETAILS</p>
                <p className="pd-execution">{project.executionDetails}</p>
              </>
            )}

            {Array.isArray(project.tags) && project.tags.length > 0 && (
              <div className="pd-tags">
                {project.tags.map((tag) => (
                  <span key={tag}>{tag.toUpperCase()}</span>
                ))}
              </div>
            )}
          </div>

          <aside className="pd-right">
            <div className="pd-meta-group">
              <div className="pd-meta-item">
                <p className="pd-label">ROLE</p>
                <strong>{project.role || "Creator"}</strong>
              </div>
              <div className="pd-meta-item">
                <p className="pd-label">TIMELINE</p>
                <strong>{project.timeline || String(new Date().getFullYear())}</strong>
              </div>
            </div>

            {isVideo ? (
              <button
                type="button"
                className="pd-view-btn"
                onClick={() => setFullMediaOpen(true)}
              >
                WATCH FULL VIDEO
              </button>
            ) : hasLink ? (
              <a
                className="pd-view-btn"
                href={project.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                VIEW PROJECT
              </a>
            ) : isImage ? (
              <button
                type="button"
                className="pd-view-btn"
                onClick={() => setFullMediaOpen(true)}
              >
                VIEW UPLOADED IMAGE
              </button>
            ) : (
              <a
                className="pd-view-btn"
                href="#contact"
                onClick={onClose}
              >
                INQUIRE ABOUT PROJECT
              </a>
            )}
            {isVideo && hasLink && (
              <a
                className="pd-view-btn pd-view-btn-secondary"
                href={project.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                VIEW PROJECT LINK
              </a>
            )}
          </aside>
        </div>
      </div>
      {fullMediaOpen && project.imageUrl && (
        <div
          className="pd-full-image-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title} full ${isVideo ? "video" : "image"}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFullMediaOpen(false);
          }}
        >
          <button
            type="button"
            className="pd-full-image-close"
            onClick={() => setFullMediaOpen(false)}
          >
            CLOSE
          </button>
          {isVideo ? (
            <PortfolioMedia
              as="video"
              src={project.imageUrl}
              controls
              autoPlay
              playsInline
              preload="auto"
              controlsList="nodownload"
            />
          ) : (
            <PortfolioMedia src={project.imageUrl} alt={`${project.title} full size`} />
          )}
        </div>
      )}
    </div>
  );
}
