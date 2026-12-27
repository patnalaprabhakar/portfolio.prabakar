import React, { useEffect, useMemo, useState } from "react";
import PortfolioMedia, {
  PortfolioAudioPlayer,
  PortfolioDocumentViewer,
} from "./PortfolioMedia.jsx";
import VideoPlayer from "./VideoPlayer.jsx";

export default function ProjectDetailModal({
  open,
  project,
  categoryName = "",
  isAdmin = false,
  onClose,
  onCurate,
  ProjectVisual,
}) {
  const [activeMediaIndex, setActiveMediaIndex] = useState(-1);

  const mediaItems = useMemo(() => {
    if (!project) return [];
    const allowed = new Set(["image", "video", "audio", "document"]);
    const items = [];
    const seen = new Set();
    if (project.imageUrl) {
      items.push({
        url: project.imageUrl,
        mediaType: allowed.has(project.mediaType) ? project.mediaType : "image",
        fileName: project.title || "Cover media",
      });
      seen.add(project.imageUrl);
    }
    if (Array.isArray(project.gallery)) {
      for (const entry of project.gallery) {
        const url = typeof entry === "string" ? entry : entry?.url;
        if (!url || seen.has(url)) continue;
        seen.add(url);
        const mediaType =
          typeof entry === "object" && allowed.has(entry?.mediaType)
            ? entry.mediaType
            : "image";
        items.push({
          url,
          mediaType,
          fileName:
            typeof entry === "object" && entry?.fileName
              ? entry.fileName
              : `${project.title || "Project"} ${items.length + 1}`,
        });
      }
    }
    return items;
  }, [project]);

  const fullMediaOpen = activeMediaIndex >= 0 && activeMediaIndex < mediaItems.length;
  const activeMedia = fullMediaOpen ? mediaItems[activeMediaIndex] : null;

  useEffect(() => {
    setActiveMediaIndex(-1);
  }, [open, project?.imageUrl, project?.title]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        if (fullMediaOpen) {
          setActiveMediaIndex(-1);
          return;
        }
        onClose();
        return;
      }
      if (fullMediaOpen && mediaItems.length > 1) {
        if (event.key === "ArrowLeft") {
          setActiveMediaIndex((curr) => (curr - 1 + mediaItems.length) % mediaItems.length);
        } else if (event.key === "ArrowRight") {
          setActiveMediaIndex((curr) => (curr + 1) % mediaItems.length);
        }
      }
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, fullMediaOpen, mediaItems.length, onClose]);

  if (!open || !project) return null;

  const badgeLabel = (project.type || categoryName || "PROJECT").toUpperCase();
  const hasLink = Boolean(project.linkUrl);
  const coverItem = mediaItems[0] ?? null;
  const isVideo = coverItem?.mediaType === "video";
  const isAudio = coverItem?.mediaType === "audio";
  const isDocument = coverItem?.mediaType === "document";
  const hasMultipleMedia = mediaItems.length > 1;
  const openLightbox = (index = 0) => {
    if (mediaItems.length > 0) setActiveMediaIndex(index);
  };
  const primaryHeroLabel = isVideo
    ? hasMultipleMedia
      ? `▶ WATCH VIDEO & FILES (${mediaItems.length})`
      : "▶ WATCH FULL VIDEO"
    : isAudio
      ? hasMultipleMedia
        ? `♪ PLAY AUDIO & FILES (${mediaItems.length})`
        : "♪ PLAY AUDIO"
      : isDocument
        ? hasMultipleMedia
          ? `VIEW PDF & FILES (${mediaItems.length})`
          : "VIEW DOCUMENT"
        : hasMultipleMedia
          ? `VIEW GALLERY (${mediaItems.length})`
          : "VIEW FULL IMAGE";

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
          className={coverItem ? "pd-hero is-expandable" : "pd-hero"}
          onClick={coverItem ? () => openLightbox(0) : undefined}
        >
          {coverItem?.mediaType === "video" ? (
            <PortfolioMedia
              as="video"
              src={coverItem.url}
              muted
              playsInline
              preload="metadata"
              className="pd-hero-img"
            />
          ) : coverItem?.mediaType === "audio" ? (
            <div className="pd-hero-file is-audio">
              <span aria-hidden="true">♪</span>
              <b>AUDIO PROJECT</b>
            </div>
          ) : coverItem?.mediaType === "document" ? (
            <div className="pd-hero-file is-doc">
              <span aria-hidden="true">PDF</span>
              <b>DOCUMENT PROJECT</b>
            </div>
          ) : coverItem ? (
            <PortfolioMedia src={coverItem.url} alt={project.title} className="pd-hero-img" />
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
            {coverItem && (
              <button
                type="button"
                className={isVideo ? "pd-full-image-btn is-video-btn" : "pd-full-image-btn"}
                onClick={(event) => {
                  event.stopPropagation();
                  openLightbox(0);
                }}
              >
                {primaryHeroLabel}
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

            {hasMultipleMedia && (
              <>
                <div className="pd-divider" />
                <p className="pd-label">PROJECT GALLERY ({mediaItems.length})</p>
                <div className="pd-gallery-strip">
                  {mediaItems.map((item, index) => (
                    <button
                      type="button"
                      className="pd-gallery-thumb"
                      key={`${item.url}-${index}`}
                      onClick={() => openLightbox(index)}
                      aria-label={`Open project media ${index + 1} of ${mediaItems.length}`}
                    >
                      {item.mediaType === "video" ? (
                        <>
                          <PortfolioMedia as="video" src={item.url} muted playsInline preload="metadata" />
                          <span className="pd-gallery-play" aria-hidden="true">▶</span>
                        </>
                      ) : item.mediaType === "audio" ? (
                        <div className="gallery-file-tile is-audio">
                          <span aria-hidden="true">♪</span>
                          <b>{item.fileName || "MP3 AUDIO"}</b>
                        </div>
                      ) : item.mediaType === "document" ? (
                        <div className="gallery-file-tile is-doc">
                          <span aria-hidden="true">PDF</span>
                          <b>{item.fileName || "DOCUMENT"}</b>
                        </div>
                      ) : (
                        <PortfolioMedia src={item.url} alt={item.fileName || `${project.title} image ${index + 1}`} loading="lazy" />
                      )}
                    </button>
                  ))}
                </div>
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

            {isVideo || isAudio || isDocument ? (
              <button
                type="button"
                className="pd-view-btn"
                onClick={() => openLightbox(0)}
              >
                {isVideo ? "WATCH FULL VIDEO" : isAudio ? "PLAY AUDIO" : "VIEW DOCUMENT"}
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
            ) : coverItem ? (
              <button
                type="button"
                className="pd-view-btn"
                onClick={() => openLightbox(0)}
              >
                {hasMultipleMedia ? `VIEW GALLERY (${mediaItems.length})` : "VIEW UPLOADED IMAGE"}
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
            {(isVideo || isAudio || isDocument) && hasLink && (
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
      {activeMedia && (
        <div
          className="pd-full-image-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${project.title} full ${activeMedia.mediaType}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveMediaIndex(-1);
          }}
        >
          {mediaItems.length > 1 && (
            <span className="pd-lightbox-counter" aria-live="polite">
              {activeMediaIndex + 1} / {mediaItems.length}
            </span>
          )}
          <button
            type="button"
            className="pd-full-image-close"
            onClick={() => setActiveMediaIndex(-1)}
          >
            CLOSE
          </button>
          {mediaItems.length > 1 && (
            <>
              <button
                type="button"
                className="pd-lightbox-nav is-prev"
                onClick={() =>
                  setActiveMediaIndex((curr) => (curr - 1 + mediaItems.length) % mediaItems.length)
                }
                aria-label="Previous media"
              >
                ←
              </button>
              <button
                type="button"
                className="pd-lightbox-nav is-next"
                onClick={() =>
                  setActiveMediaIndex((curr) => (curr + 1) % mediaItems.length)
                }
                aria-label="Next media"
              >
                →
              </button>
            </>
          )}
          {activeMedia.mediaType === "video" ? (
            <VideoPlayer
              key={activeMedia.url}
              src={activeMedia.url}
              autoPlay
            />
          ) : activeMedia.mediaType === "audio" ? (
            <PortfolioAudioPlayer
              key={activeMedia.url}
              src={activeMedia.url}
              title={activeMedia.fileName || `${project.title} audio`}
              autoPlay
            />
          ) : activeMedia.mediaType === "document" ? (
            <PortfolioDocumentViewer
              key={activeMedia.url}
              src={activeMedia.url}
              title={activeMedia.fileName || `${project.title}.pdf`}
            />
          ) : (
            <PortfolioMedia
              key={activeMedia.url}
              src={activeMedia.url}
              alt={activeMedia.fileName || `${project.title} media ${activeMediaIndex + 1}`}
            />
          )}
        </div>
      )}
    </div>
  );
}
