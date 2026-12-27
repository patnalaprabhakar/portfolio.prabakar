import React, { useState } from "react";
import PortfolioMedia, { usePortfolioMediaUrl } from "./PortfolioMedia.jsx";

const MAX_FILE_SIZE = 60 * 1024 * 1024;
const UPLOAD_CHUNK_SIZE = 4 * 1024 * 1024;
const MAX_GALLERY_ITEMS = 12;
const FILE_TYPES = {
  image: {
    accept: "image/jpeg,image/png,image/webp",
    description: "JPG, PNG, or WebP · max 60 MB",
  },
  media: {
    accept: "image/jpeg,image/png,image/webp,video/mp4,video/webm",
    description: "JPG, PNG, WebP, MP4, or WebM · max 60 MB",
  },
  pdf: {
    accept: "application/pdf",
    description: "PDF · max 60 MB",
  },
};

export async function uploadPortfolioMediaFile(file) {
  const uploadId = crypto.randomUUID();
  const chunkCount = Math.ceil(file.size / UPLOAD_CHUNK_SIZE);
  let result;
  for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
    const start = chunkIndex * UPLOAD_CHUNK_SIZE;
    const response = await fetch("/.netlify/functions/portfolio-media-upload", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "content-type": file.type,
        "x-file-name": encodeURIComponent(file.name),
        "x-upload-id": uploadId,
        "x-chunk-index": String(chunkIndex),
        "x-chunk-count": String(chunkCount),
      },
      body: file.slice(start, Math.min(start + UPLOAD_CHUNK_SIZE, file.size)),
    });
    const responseText = await response.text();
    try {
      result = JSON.parse(responseText);
    } catch {
      if (response.status === 413 || /payload too large/i.test(responseText)) {
        throw new Error("The server rejected an upload chunk. Try again, or ask the site host to raise its request size limit.");
      }
      throw new Error(responseText.trim() || "The server returned an invalid upload response.");
    }
    if (!response.ok) {
      throw new Error(result.error || "Media upload failed.");
    }
  }
  if (
    typeof result.url !== "string" ||
    !result.url.startsWith("/.netlify/functions/portfolio-media?id=")
  ) {
    throw new Error("The upload response did not include an app media URL.");
  }
  return {
    url: result.url,
    mediaType: file.type.startsWith("video/") ? "video" : "image",
  };
}

export function GalleryUploadField({
  label = "ADDITIONAL PROJECT IMAGES (GALLERY)",
  items = [],
  onChange,
  onUploadingChange,
}) {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [previewIndex, setPreviewIndex] = useState(-1);

  const safeItems = Array.isArray(items) ? items : [];
  const remaining = Math.max(0, MAX_GALLERY_ITEMS - safeItems.length);
  const accepted = FILE_TYPES.image.accept.split(",");

  const handleFilesChange = async (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setError("");

    if (files.length > remaining) {
      setError(`You can add up to ${remaining} more image${remaining === 1 ? "" : "s"} (max ${MAX_GALLERY_ITEMS} per project).`);
      return;
    }

    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        setError(`"${file.name}" is larger than 60 MB.`);
        return;
      }
      if (!accepted.includes(file.type)) {
        setError(`"${file.name}" must be a JPG, PNG, or WebP image.`);
        return;
      }
    }

    setUploading(true);
    onUploadingChange?.(true);
    const uploaded = [];
    try {
      for (let index = 0; index < files.length; index += 1) {
        setProgress(`Uploading image ${index + 1} of ${files.length}...`);
        uploaded.push(await uploadPortfolioMediaFile(files[index]));
      }
      onChange([...safeItems, ...uploaded]);
    } catch (uploadError) {
      if (uploaded.length > 0) {
        onChange([...safeItems, ...uploaded]);
      }
      setError(uploadError instanceof Error ? uploadError.message : "Image upload failed.");
    } finally {
      setUploading(false);
      setProgress("");
      onUploadingChange?.(false);
    }
  };

  const moveItem = (from, to) => {
    if (to < 0 || to >= safeItems.length) return;
    const next = [...safeItems];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onChange(next);
  };

  const removeItem = (index) => {
    if (previewIndex === index) setPreviewIndex(-1);
    onChange(safeItems.filter((_, i) => i !== index));
  };

  const previewItem = previewIndex >= 0 ? safeItems[previewIndex] : null;

  return (
    <div className="gallery-upload-field">
      <label className="cc-field">
        <span>{label} ({safeItems.length} / {MAX_GALLERY_ITEMS})</span>
        <input
          type="file"
          multiple
          accept={FILE_TYPES.image.accept}
          aria-label={label}
          disabled={uploading || remaining === 0}
          onChange={handleFilesChange}
        />
        <span className="cc-helper">
          {uploading
            ? progress
            : remaining === 0
              ? `Maximum ${MAX_GALLERY_ITEMS} gallery images reached.`
              : `Select one or multiple JPG, PNG, or WebP images · max 60 MB each · stored in Turso`}
        </span>
      </label>

      {safeItems.length > 0 && (
        <div className="gallery-upload-grid">
          {safeItems.map((item, index) => (
            <div className="gallery-thumb-card" key={`${item.url}-${index}`}>
              <button
                type="button"
                className="gallery-thumb-preview"
                onClick={() => setPreviewIndex(index)}
                aria-label={`View gallery image ${index + 1}`}
              >
                {item.mediaType === "video" ? (
                  <PortfolioMedia as="video" src={item.url} muted playsInline preload="metadata" />
                ) : (
                  <PortfolioMedia src={item.url} alt={`Gallery image ${index + 1}`} />
                )}
              </button>
              <div className="gallery-thumb-actions">
                <button
                  type="button"
                  onClick={() => moveItem(index, index - 1)}
                  disabled={uploading || index === 0}
                  aria-label={`Move gallery image ${index + 1} left`}
                  title="Move left"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(index, index + 1)}
                  disabled={uploading || index === safeItems.length - 1}
                  aria-label={`Move gallery image ${index + 1} right`}
                  title="Move right"
                >
                  →
                </button>
                <button
                  type="button"
                  className="is-danger"
                  onClick={() => removeItem(index)}
                  disabled={uploading}
                  aria-label={`Remove gallery image ${index + 1}`}
                  title="Remove"
                >
                  ×
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {previewItem && (
        <div
          className="media-viewer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Gallery preview ${previewIndex + 1}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreviewIndex(-1);
          }}
        >
          <div className="media-viewer-panel">
            <button type="button" className="media-viewer-close" onClick={() => setPreviewIndex(-1)}>
              CLOSE
            </button>
            {previewItem.mediaType === "video" ? (
              <PortfolioMedia as="video" src={previewItem.url} controls autoPlay playsInline />
            ) : (
              <PortfolioMedia src={previewItem.url} alt={`Gallery image ${previewIndex + 1} full size`} />
            )}
          </div>
        </div>
      )}

      {error && <p className="cc-error" role="alert">{error}</p>}
    </div>
  );
}

export default function MediaUploadField({
  label,
  kind,
  value,
  mediaType = "image",
  onChange,
  onMediaTypeChange,
  onUploadingChange,
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const documentUrl = usePortfolioMediaUrl(kind === "pdf" ? value : "");
  const fileType = FILE_TYPES[kind];
  const hasExternalValue =
    value && !value.startsWith("/.netlify/functions/portfolio-media?id=");
  const removeLabel =
    kind === "pdf" ? "REMOVE PDF" : mediaType === "video" ? "REMOVE VIDEO" : "REMOVE IMAGE";

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");

    if (file.size > MAX_FILE_SIZE) {
      setError("Choose a file no larger than 60 MB.");
      return;
    }
    if (!fileType.accept.split(",").includes(file.type)) {
      setError(`Choose a supported ${kind === "pdf" ? "PDF" : "image or video"} file.`);
      return;
    }

    setUploading(true);
    onUploadingChange?.(true);
    try {
      const uploaded = await uploadPortfolioMediaFile(file);
      onChange(uploaded.url);
      onMediaTypeChange?.(uploaded.mediaType);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Media upload failed.");
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  };

  const handleRemove = () => {
    setViewerOpen(false);
    setError("");
    onChange("");
    if (kind === "media") onMediaTypeChange?.("image");
  };

  return (
    <div className="media-upload-field">
      <label className="cc-field">
        <span>{label}</span>
        <input
          type="file"
          accept={fileType.accept}
          aria-label={label}
          disabled={uploading}
          onChange={handleFileChange}
        />
        <span className="cc-helper">
          {uploading
            ? "Uploading to Turso..."
            : `${fileType.description} · stored in Turso and served by this app`}
        </span>
      </label>
      {hasExternalValue && (
        <p className="cc-helper" role="status">
          This existing file is still linked externally. Upload it here to store it in Turso.
        </p>
      )}
      {value &&
        (kind === "image" || kind === "media" ? (
          <button
            type="button"
            className="media-upload-preview-button"
            onClick={() => setViewerOpen(true)}
            aria-label={`View uploaded ${mediaType === "video" ? "video" : "image"} for ${label}`}
          >
            {mediaType === "video" ? (
              <PortfolioMedia as="video" className="media-upload-preview" src={value} muted playsInline preload="metadata" />
            ) : (
              <PortfolioMedia className="media-upload-preview" src={value} alt={`${label} preview`} />
            )}
            <span>VIEW {mediaType === "video" ? "VIDEO" : "IMAGE"}</span>
          </button>
        ) : (
          <div className="media-document-actions">
            <button type="button" className="media-upload-current" onClick={() => setViewerOpen(true)}>
              VIEW DOCUMENT
            </button>
            <a className="media-upload-current" href={documentUrl || undefined} download>
              DOWNLOAD DOCUMENT
            </a>
          </div>
        ))}
      {value && (
        <button
          type="button"
          className="media-upload-remove"
          onClick={handleRemove}
          disabled={uploading}
        >
          {removeLabel}
        </button>
      )}
      {viewerOpen && value && (
        <div
          className="media-viewer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${label} full-size preview`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewerOpen(false);
          }}
        >
          <div className="media-viewer-panel">
            <button type="button" className="media-viewer-close" onClick={() => setViewerOpen(false)}>
              CLOSE
            </button>
            {kind === "pdf" ? (
              <iframe className="media-document-preview" src={documentUrl} title={`${label} preview`} />
            ) : mediaType === "video" ? (
              <PortfolioMedia as="video" src={value} controls autoPlay playsInline />
            ) : (
              <PortfolioMedia src={value} alt={`${label} full size`} />
            )}
          </div>
        </div>
      )}
      {error && <p className="cc-error" role="alert">{error}</p>}
    </div>
  );
}
