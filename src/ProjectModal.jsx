import React, { useEffect, useState } from "react";
import MediaUploadField, { GalleryUploadField } from "./MediaUploadField.jsx";

export default function ProjectModal({
  open,
  mode = "edit",
  initialProject,
  categoryName = "",
  categories = [],
  busy = false,
  error = "",
  onClose,
  onSave,
}) {
  const [draft, setDraft] = useState({
    title: "",
    type: "PROJECT",
    category: "",
    description: "",
    executionDetails: "",
    role: "",
    timeline: "",
    visual: "assistant",
    imageUrl: "",
    mediaType: "image",
    gallery: [],
    linkUrl: "",
    tagsText: "",
  });
  const [localError, setLocalError] = useState("");
  const [mediaUploading, setMediaUploading] = useState(false);

  useEffect(() => {
    if (open && initialProject) {
      setDraft({
        title: initialProject.title ?? "",
        type: initialProject.type ?? "PROJECT",
        category: initialProject.category || categoryName || "",
        description: initialProject.description ?? "",
        executionDetails: initialProject.executionDetails ?? "",
        role: initialProject.role ?? "",
        timeline: initialProject.timeline ?? "",
        visual: initialProject.visual ?? "assistant",
        imageUrl: initialProject.imageUrl ?? "",
        mediaType: initialProject.mediaType ?? "image",
        gallery: Array.isArray(initialProject.gallery) ? initialProject.gallery : [],
        linkUrl: initialProject.linkUrl ?? "",
        tagsText: Array.isArray(initialProject.tags) ? initialProject.tags.join(", ") : "",
      });
      setLocalError("");
      setMediaUploading(false);
    }
  }, [open, initialProject]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy && !mediaUploading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, mediaUploading, onClose]);

  if (!open) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLocalError("");
    if (mediaUploading) {
      setLocalError("Wait for the media upload to finish before saving this project.");
      return;
    }
    const tags = draft.tagsText
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);
    if (!draft.title.trim() || !draft.description.trim()) {
      setLocalError("Project title and narrative are required.");
      return;
    }
    if (tags.length === 0) {
      setLocalError("Add at least one tag (comma separated).");
      return;
    }
    await onSave({
      title: draft.title.trim(),
      type: draft.type.trim() || "PROJECT",
      category: draft.category.trim(),
      description: draft.description.trim(),
      executionDetails: draft.executionDetails.trim(),
      role: draft.role.trim(),
      timeline: draft.timeline.trim(),
      visual: draft.visual,
      imageUrl: draft.imageUrl.trim(),
      mediaType: draft.mediaType,
      gallery: draft.gallery,
      linkUrl: draft.linkUrl.trim(),
      tags,
    });
  };

  const shownError = localError || error;

  return (
    <div
      className="cc-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy && !mediaUploading) onClose();
      }}
    >
      <form className="cc-modal project-modal" onSubmit={handleSubmit}>
        <div className="cc-header">
          <div className="cc-brand">
            <div className="cc-icon-badge is-blue-badge" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21 15 16 10 5 21" />
              </svg>
            </div>
            <div>
              <h2 id="project-modal-title">
                {mode === "create" ? "New Project Entry" : "Curate Project"}
              </h2>
              <p className="cc-subtitle is-blue-text">
                {categoryName ? categoryName.toUpperCase() : "ARCHIVE ENTRY"}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="cc-close"
            onClick={onClose}
            disabled={busy || mediaUploading}
            aria-label="Close project editor"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="cc-body">
          {shownError && <p className="cc-error" role="alert">{shownError}</p>}

          <div className="cc-grid-2">
            <label className="cc-field">
              <span>PROJECT TITLE</span>
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft((curr) => ({ ...curr, title: e.target.value }))}
                maxLength="90"
                required
              />
            </label>
            <label className="cc-field">
              <span>BADGE / TYPE</span>
              <input
                type="text"
                placeholder="VIDEO PROJECT"
                value={draft.type}
                onChange={(e) => setDraft((curr) => ({ ...curr, type: e.target.value }))}
                maxLength="50"
                required
              />
            </label>
          </div>

          {Array.isArray(categories) && categories.length > 0 && (
            <label className="cc-field">
              <span>ARCHIVE / CATEGORY</span>
              <select
                value={draft.category}
                onChange={(e) => setDraft((curr) => ({ ...curr, category: e.target.value }))}
              >
                <option value="">Select archive...</option>
                {categories.map((cat) => (
                  <option key={cat.name} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="cc-grid-2">
            <label className="cc-field">
              <span>ROLE</span>
              <input
                type="text"
                placeholder="UI/UX Designer / Video Creator"
                value={draft.role}
                onChange={(e) => setDraft((curr) => ({ ...curr, role: e.target.value }))}
                maxLength="80"
              />
            </label>
            <label className="cc-field">
              <span>TIMELINE</span>
              <input
                type="text"
                placeholder="2025"
                value={draft.timeline}
                onChange={(e) => setDraft((curr) => ({ ...curr, timeline: e.target.value }))}
                maxLength="40"
              />
            </label>
          </div>

          <MediaUploadField
            label="PROJECT COVER (IMAGE, VIDEO, MP3, OR PDF)"
            kind="media"
            value={draft.imageUrl}
            mediaType={draft.mediaType}
            onChange={(value) => setDraft((curr) => ({ ...curr, imageUrl: value }))}
            onMediaTypeChange={(mediaType) => setDraft((curr) => ({ ...curr, mediaType }))}
            onUploadingChange={setMediaUploading}
          />

          <GalleryUploadField
            label="ADDITIONAL PROJECT FILES (IMAGES, VIDEOS, MP3, PDF)"
            items={draft.gallery}
            onChange={(gallery) => setDraft((curr) => ({ ...curr, gallery }))}
            onUploadingChange={setMediaUploading}
          />

          <label className="cc-field">
            <span>PROJECT REDIRECT URL (VIEW PROJECT)</span>
            <input
              type="text"
              placeholder="https://... (Behance, Figma, Drive, YouTube, live site)"
              value={draft.linkUrl}
              onChange={(e) => setDraft((curr) => ({ ...curr, linkUrl: e.target.value }))}
              maxLength="500"
            />
          </label>

          <div className="cc-grid-2">
            <label className="cc-field">
              <span>TAGS (COMMA SEPARATED)</span>
              <input
                type="text"
                placeholder="UI/UX, MOBILE, MOTION"
                value={draft.tagsText}
                onChange={(e) => setDraft((curr) => ({ ...curr, tagsText: e.target.value }))}
                required
              />
            </label>
            <label className="cc-field">
              <span>FALLBACK VISUAL STYLE</span>
              <select
                value={draft.visual}
                onChange={(e) => setDraft((curr) => ({ ...curr, visual: e.target.value }))}
              >
                <option value="assistant">Assistant</option>
                <option value="portfolio">Portfolio</option>
                <option value="collaboration">Collaboration</option>
              </select>
            </label>
          </div>

          <label className="cc-field">
            <span>THE NARRATIVE</span>
            <textarea
              rows="3"
              value={draft.description}
              onChange={(e) => setDraft((curr) => ({ ...curr, description: e.target.value }))}
              maxLength="500"
              required
            />
          </label>

          <label className="cc-field">
            <span>EXECUTION DETAILS</span>
            <textarea
              rows="3"
              placeholder="Optional technical, design, or cinematography details..."
              value={draft.executionDetails}
              onChange={(e) => setDraft((curr) => ({ ...curr, executionDetails: e.target.value }))}
              maxLength="800"
            />
          </label>
        </div>

        <div className="cc-footer">
          <button
            type="button"
            className="cc-btn-cancel"
            onClick={onClose}
            disabled={busy || mediaUploading}
          >
            CANCEL
          </button>
          <button type="submit" className="cc-btn-apply" disabled={busy || mediaUploading}>
            {mediaUploading
              ? "UPLOADING MEDIA..."
              : busy
                ? "SAVING..."
                : mode === "create"
                  ? "CREATE ENTRY"
                  : "SAVE CHANGES"}
          </button>
        </div>
      </form>
    </div>
  );
}
