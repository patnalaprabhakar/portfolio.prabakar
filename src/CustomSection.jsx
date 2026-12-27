import React, { useEffect, useMemo, useState } from "react";
import PortfolioMedia, {
  PortfolioAudioPlayer,
  PortfolioDocumentViewer,
} from "./PortfolioMedia.jsx";
import VideoPlayer from "./VideoPlayer.jsx";

export default function CustomSection({
  tab,
  sectionNumber,
  isAdmin = false,
  onEdit,
}) {
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [activeMedia, setActiveMedia] = useState(null);

  const items = Array.isArray(tab?.items) ? tab.items : [];
  const layout =
    tab?.layout === "timeline" || tab?.layout === "tags" ? tab.layout : "cards";
  const heading = (tab?.heading || tab?.label || "Custom Section").trim();
  const eyebrowLabel = (tab?.eyebrow || tab?.label || "SECTION").trim().toUpperCase();
  const numberLabel = String(sectionNumber).padStart(2, "0");

  const categories = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of items) {
      const cat = (item?.category || "").trim();
      if (cat && !seen.has(cat.toLowerCase())) {
        seen.add(cat.toLowerCase());
        list.push(cat);
      }
    }
    return list;
  }, [items]);

  useEffect(() => {
    if (
      selectedCategory !== "ALL" &&
      !categories.some((c) => c.toLowerCase() === selectedCategory.toLowerCase())
    ) {
      setSelectedCategory("ALL");
    }
  }, [categories, selectedCategory]);

  useEffect(() => {
    if (!activeMedia) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setActiveMedia(null);
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [activeMedia]);

  const filteredItems = useMemo(() => {
    if (selectedCategory === "ALL") return items;
    return items.filter(
      (item) => (item?.category || "").trim().toLowerCase() === selectedCategory.toLowerCase(),
    );
  }, [items, selectedCategory]);

  const groupedByCategory = useMemo(() => {
    const groups = new Map();
    for (const item of filteredItems) {
      const key = (item?.category || "").trim() || tab?.label || "General";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
    return Array.from(groups.entries());
  }, [filteredItems, tab?.label]);

  const hasContent = items.length > 0 || Boolean(tab?.notes?.trim());
  if (!hasContent && !isAdmin) return null;

  const renderMediaTrigger = (item) => {
    if (!item?.imageUrl) return null;
    const type = item.mediaType || "image";
    const open = () =>
      setActiveMedia({
        url: item.imageUrl,
        mediaType: type,
        title: item.fileName || item.title || tab.label,
      });

    return (
      <button
        type="button"
        className="custom-card-media"
        onClick={open}
        aria-label={`View ${type} for ${item.title}`}
      >
        {type === "video" ? (
          <>
            <PortfolioMedia as="video" src={item.imageUrl} muted playsInline preload="metadata" />
            <span className="archive-video-badge">▶ VIDEO</span>
          </>
        ) : type === "audio" ? (
          <div className="gallery-file-tile is-audio is-card">
            <span aria-hidden="true">♪</span>
            <b>{item.fileName || "MP3 AUDIO"}</b>
          </div>
        ) : type === "document" ? (
          <div className="gallery-file-tile is-doc is-card">
            <span aria-hidden="true">PDF</span>
            <b>{item.fileName || "DOCUMENT"}</b>
          </div>
        ) : (
          <PortfolioMedia src={item.imageUrl} alt={item.title} loading="lazy" />
        )}
      </button>
    );
  };

  return (
    <section className="custom-section section-shell" id={`section-${tab.id}`}>
      <div className="section-heading">
        <div>
          <p className="eyebrow">
            {numberLabel} — {eyebrowLabel}
          </p>
          <h2>
            {heading}
            {heading.endsWith(".") ? "" : <span>.</span>}
          </h2>
        </div>
        <div className="custom-section-head-right">
          {tab?.description && <p className="section-intro">{tab.description}</p>}
          {isAdmin && onEdit && (
            <button type="button" className="archive-new-entry-btn" onClick={() => onEdit(tab.id)}>
              MANAGE {tab.label.toUpperCase()}
            </button>
          )}
        </div>
      </div>

      {categories.length > 1 && (
        <div className="project-filter-bar" role="tablist" aria-label={`Filter ${tab.label}`}>
          <button
            type="button"
            className={selectedCategory === "ALL" ? "filter-chip is-active" : "filter-chip"}
            onClick={() => setSelectedCategory("ALL")}
          >
            ALL ({items.length})
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={
                selectedCategory.toLowerCase() === cat.toLowerCase()
                  ? "filter-chip is-active"
                  : "filter-chip"
              }
              onClick={() => setSelectedCategory(cat)}
            >
              {cat.toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {items.length > 0 && layout === "cards" && (
        <div className="custom-card-grid">
          {filteredItems.map((item, index) => (
            <article className="archive-entry-card custom-item-card" key={`${item.title}-${index}`}>
              {renderMediaTrigger(item)}
              <div className="archive-card-body">
                <div className="archive-card-tags">
                  {item.category && <span>{item.category.toUpperCase()}</span>}
                  {item.period && <span>{item.period.toUpperCase()}</span>}
                </div>
                <h3>{item.title}</h3>
                {item.subtitle && <p className="custom-item-subtitle">{item.subtitle}</p>}
                {item.description && <p>{item.description}</p>}
                <div className="archive-card-footer">
                  {item.imageUrl ? (
                    <button
                      type="button"
                      className="custom-inline-action"
                      onClick={() =>
                        setActiveMedia({
                          url: item.imageUrl,
                          mediaType: item.mediaType || "image",
                          title: item.fileName || item.title || tab.label,
                        })
                      }
                    >
                      {item.mediaType === "video"
                        ? "▶ WATCH VIDEO"
                        : item.mediaType === "audio"
                          ? "♪ PLAY AUDIO"
                          : item.mediaType === "document"
                            ? "VIEW PDF"
                            : "VIEW MEDIA"}
                    </button>
                  ) : (
                    <span className="archive-card-meta">
                      {(item.subtitle || item.category || tab.label).toUpperCase()}
                    </span>
                  )}
                  {item.linkUrl && (
                    <a
                      className="archive-card-cta"
                      href={item.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      VIEW CREDENTIAL ↗
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {items.length > 0 && layout === "timeline" && (
        <div className="journey-cards">
          {filteredItems.map((item, index) => (
            <article className="journey-card" key={`${item.title}-${index}`}>
              <div className="journey-card-meta">
                <span className="journey-card-index">{String(index + 1).padStart(2, "0")}</span>
                <p className="journey-card-period">
                  {[item.period, item.category].filter(Boolean).join(" · ")}
                </p>
                <h3>{item.title}</h3>
                {item.subtitle && <p className="journey-card-company">{item.subtitle}</p>}
              </div>
              <div className="custom-timeline-body">
                {item.description && <p className="body-copy">{item.description}</p>}
                <div className="custom-timeline-links">
                  {item.imageUrl && (
                    <button
                      type="button"
                      className="custom-inline-action"
                      onClick={() =>
                        setActiveMedia({
                          url: item.imageUrl,
                          mediaType: item.mediaType || "image",
                          title: item.fileName || item.title || tab.label,
                        })
                      }
                    >
                      {item.mediaType === "video"
                        ? "▶ WATCH VIDEO"
                        : item.mediaType === "audio"
                          ? "♪ PLAY AUDIO"
                          : item.mediaType === "document"
                            ? "VIEW PDF"
                            : "VIEW MEDIA"}
                    </button>
                  )}
                  {item.linkUrl && (
                    <a
                      className="archive-card-cta"
                      href={item.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      VIEW LINK ↗
                    </a>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {items.length > 0 && layout === "tags" && (
        <div className="expertise-grid">
          {groupedByCategory.map(([groupName, groupItems], index) => (
            <article className="expertise-group" key={groupName}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <h3>{groupName}</h3>
              <div className="skill-chips">
                {groupItems.map((item, itemIdx) =>
                  item.linkUrl ? (
                    <a
                      key={`${item.title}-${itemIdx}`}
                      href={item.linkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="custom-chip-link"
                    >
                      {item.title}
                      {item.period ? ` · ${item.period}` : ""} ↗
                    </a>
                  ) : item.imageUrl ? (
                    <button
                      key={`${item.title}-${itemIdx}`}
                      type="button"
                      className="custom-chip-link"
                      onClick={() =>
                        setActiveMedia({
                          url: item.imageUrl,
                          mediaType: item.mediaType || "image",
                          title: item.fileName || item.title || tab.label,
                        })
                      }
                    >
                      {item.title}
                      {item.period ? ` · ${item.period}` : ""}
                    </button>
                  ) : (
                    <span key={`${item.title}-${itemIdx}`}>
                      {item.title}
                      {item.period ? ` · ${item.period}` : ""}
                    </span>
                  ),
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {tab?.notes?.trim() && (
        <div className="custom-section-notes">
          {tab.notes.split("\n").map((line, i) =>
            line.trim() ? <p key={i}>{line}</p> : null,
          )}
        </div>
      )}

      {!hasContent && isAdmin && (
        <p className="project-empty-filter">
          No entries in {tab.label} yet. Click <strong>MANAGE {tab.label.toUpperCase()}</strong> to add items and publish them to your portfolio.
        </p>
      )}

      {activeMedia && (
        <div
          className="pd-full-image-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={activeMedia.title}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setActiveMedia(null);
          }}
        >
          <button
            type="button"
            className="pd-full-image-close"
            onClick={() => setActiveMedia(null)}
          >
            CLOSE
          </button>
          {activeMedia.mediaType === "video" ? (
            <VideoPlayer src={activeMedia.url} autoPlay />
          ) : activeMedia.mediaType === "audio" ? (
            <PortfolioAudioPlayer src={activeMedia.url} title={activeMedia.title} autoPlay />
          ) : activeMedia.mediaType === "document" ? (
            <PortfolioDocumentViewer src={activeMedia.url} title={activeMedia.title} />
          ) : (
            <PortfolioMedia src={activeMedia.url} alt={activeMedia.title} />
          )}
        </div>
      )}
    </section>
  );
}
