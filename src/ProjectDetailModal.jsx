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
  const [fullImageOpen, setFullImageOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  useEffect(() => {
    if (!fullImageOpen) return;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setFullImageOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [fullImageOpen]);

  if (!open || !project) return null;

  const badgeLabel = (project.type || categoryName || "PROJECT").toUpperCase();
  const hasLink = Boolean(project.linkUrl);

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
        <div className="pd-hero">
          {project.imageUrl ? (
              project.mediaType === "video" ? <PortfolioMedia as="video" src={project.imageUrl} controls playsInline className="pd-hero-img" /> : <PortfolioMedia src={project.imageUrl} alt={project.title} className="pd-hero-img" />
          ) : ProjectVisual ? (
            <div className="pd-hero-visual">
              <ProjectVisual variant={project.visual} />
            </div>
          ) : null}
          <div className="pd-hero-scrim" aria-hidden="true" />

          <div className="pd-top-actions">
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
            {project.imageUrl && project.mediaType !== "video" && (
              <button
                type="button"
                className="pd-full-image-btn"
                onClick={() => setFullImageOpen(true)}
              >
                VIEW FULL IMAGE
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

            {hasLink ? (
              <a
                className="pd-view-btn"
                href={project.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                VIEW PROJECT
              </a>
            ) : project.imageUrl && project.mediaType !== "video" ? (
              <button
                type="button"
                className="pd-view-btn"
                onClick={() => setFullImageOpen(true)}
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
          </aside>
        </div>
      </div>
      {fullImageOpen && project.imageUrl && project.mediaType !== "video" && (
        <div
          className="pd-full-image-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title} full image`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setFullImageOpen(false);
          }}
        >
          <button
            type="button"
            className="pd-full-image-close"
            onClick={() => setFullImageOpen(false)}
          >
            CLOSE
          </button>
          <PortfolioMedia src={project.imageUrl} alt={`${project.title} full size`} />
        </div>
      )}
    </div>
  );
}
