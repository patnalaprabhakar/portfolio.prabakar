import React, { useState } from "react";
import PortfolioMedia, {
  PortfolioAudioPlayer,
  PortfolioDocumentViewer,
  usePortfolioMediaUrl,
} from "./PortfolioMedia.jsx";
import VideoPlayer from "./VideoPlayer.jsx";

const MAX_FILE_SIZE = 200 * 1024 * 1024;
const UPLOAD_CHUNK_SIZE = 2 * 1024 * 1024;
const MAX_CHUNK_RETRIES = 4;
const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);
const MAX_GALLERY_ITEMS = 12;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isFriendlyNetworkError(error) {
  return (
    error instanceof TypeError ||
    /failed to fetch|networkerror|load failed|network request failed/i.test(error?.message || "")
  );
}
const FILE_TYPES = {
  image: {
    accept: "image/jpeg,image/png,image/webp",
    description: "JPG, PNG, or WebP · max 200 MB",
  },
  media: {
    accept: "image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp3,application/pdf",
    description: "JPG, PNG, WebP, MP4, WebM, MP3, or PDF · max 200 MB",
  },
  pdf: {
    accept: "application/pdf",
    description: "PDF · max 200 MB",
  },
};

function normalizeUploadMimeType(file) {
  const type = (file?.type || "").toLowerCase();
  if (type === "audio/mp3" || type === "audio/x-mp3" || type === "audio/mpeg3") {
    return "audio/mpeg";
  }
  if (!type && /\.mp3$/i.test(file?.name || "")) return "audio/mpeg";
  if (!type && /\.pdf$/i.test(file?.name || "")) return "application/pdf";
  return type;
}

function classifyMediaType(mimeType) {
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (mimeType === "application/pdf") return "document";
  return "image";
}

export async function uploadPortfolioMediaFile(file, onProgress) {
  const mimeType = normalizeUploadMimeType(file);
  const uploadId = crypto.randomUUID();
  const chunkCount = Math.ceil(file.size / UPLOAD_CHUNK_SIZE);
  let result;
  for (let chunkIndex = 0; chunkIndex < chunkCount; chunkIndex += 1) {
    const start = chunkIndex * UPLOAD_CHUNK_SIZE;
    const chunkBlob = file.slice(start, Math.min(start + UPLOAD_CHUNK_SIZE, file.size));
    onProgress?.(chunkIndex, chunkCount);

    let lastError = null;
    for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt += 1) {
      try {
        const response = await fetch("/.netlify/functions/portfolio-media-upload", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "content-type": mimeType,
            "x-file-name": encodeURIComponent(file.name),
            "x-upload-id": uploadId,
            "x-chunk-index": String(chunkIndex),
            "x-chunk-count": String(chunkCount),
          },
          body: chunkBlob,
        });
        const responseText = await response.text();
        if (RETRYABLE_STATUSES.has(response.status) && attempt < MAX_CHUNK_RETRIES) {
          lastError = new Error(`Temporary server error (${response.status}).`);
          onProgress?.(chunkIndex, chunkCount, `retrying ${attempt + 1}/${MAX_CHUNK_RETRIES}`);
          await sleep(600 * attempt * attempt);
          continue;
        }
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
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (isFriendlyNetworkError(err) && attempt < MAX_CHUNK_RETRIES) {
          onProgress?.(chunkIndex, chunkCount, `retrying ${attempt + 1}/${MAX_CHUNK_RETRIES}`);
          await sleep(600 * attempt * attempt);
          continue;
        }
        throw isFriendlyNetworkError(err)
          ? new Error("Upload connection dropped (Failed to fetch). Check your internet connection and try again.")
          : err;
      }
    }
    if (lastError) {
      throw isFriendlyNetworkError(lastError)
        ? new Error("Upload connection dropped (Failed to fetch). Check your internet connection and try again.")
        : lastError;
    }
    onProgress?.(chunkIndex + 1, chunkCount);
  }
  if (
    typeof result.url !== "string" ||
    !result.url.startsWith("/.netlify/functions/portfolio-media?id=")
  ) {
    throw new Error("The upload response did not include an app media URL.");
  }
  return {
    url: result.url,
    mediaType: classifyMediaType(mimeType),
    fileName: (file.name || "file").slice(0, 100),
  };
}

export function GalleryUploadField({
  label = "ADDITIONAL PROJECT FILES (IMAGES, VIDEOS, MP3, PDF)",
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
  const accepted = FILE_TYPES.media.accept.split(",");

  const handleFilesChange = async (event) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setError("");

    if (files.length > remaining) {
      setError(`You can add up to ${remaining} more file${remaining === 1 ? "" : "s"} (max ${MAX_GALLERY_ITEMS} per project).`);
      return;
    }

    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        setError(`"${file.name}" is larger than 200 MB.`);
        return;
      }
      const mimeType = normalizeUploadMimeType(file);
      if (!accepted.includes(mimeType)) {
        setError(`"${file.name}" must be a JPG, PNG, WebP, MP4, WebM, MP3, or PDF file.`);
        return;
      }
    }

    setUploading(true);
    onUploadingChange?.(true);
    const uploaded = [];
    try {
      for (let index = 0; index < files.length; index += 1) {
        const currentFile = files[index];
        uploaded.push(
          await uploadPortfolioMediaFile(currentFile, (done, total, note) => {
            const pct = total > 0 ? Math.round((done / total) * 100) : 0;
            const suffix = note ? ` · ${note}` : "";
            setProgress(
              `Uploading ${index + 1}/${files.length}: ${currentFile.name} (${pct}%${suffix})...`,
            );
          }),
        );
      }
      onChange([...safeItems, ...uploaded]);
    } catch (uploadError) {
      if (uploaded.length > 0) {
        onChange([...safeItems, ...uploaded]);
      }
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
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
          accept={FILE_TYPES.media.accept}
          aria-label={label}
          disabled={uploading || remaining === 0}
          onChange={handleFilesChange}
        />
        <span className="cc-helper">
          {uploading
            ? progress
            : remaining === 0
              ? `Maximum ${MAX_GALLERY_ITEMS} additional files reached.`
              : `Select one or multiple images, videos (MP4/WebM), audio (MP3), or PDFs · max 200 MB each · stored in Turso`}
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
                aria-label={`View uploaded ${item.mediaType || "image"} ${index + 1}`}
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
                  <PortfolioMedia src={item.url} alt={item.fileName || `Gallery image ${index + 1}`} />
                )}
              </button>
              <div className="gallery-thumb-actions">
                <button
                  type="button"
                  onClick={() => moveItem(index, index - 1)}
                  disabled={uploading || index === 0}
                  aria-label={`Move file ${index + 1} left`}
                  title="Move left"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => moveItem(index, index + 1)}
                  disabled={uploading || index === safeItems.length - 1}
                  aria-label={`Move file ${index + 1} right`}
                  title="Move right"
                >
                  →
                </button>
                <button
                  type="button"
                  className="is-danger"
                  onClick={() => removeItem(index)}
                  disabled={uploading}
                  aria-label={`Remove file ${index + 1}`}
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
          aria-label={`File preview ${previewIndex + 1}`}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setPreviewIndex(-1);
          }}
        >
          <div className="media-viewer-panel">
            <button type="button" className="media-viewer-close" onClick={() => setPreviewIndex(-1)}>
              CLOSE
            </button>
            {previewItem.mediaType === "video" ? (
              <VideoPlayer src={previewItem.url} autoPlay />
            ) : previewItem.mediaType === "audio" ? (
              <PortfolioAudioPlayer
                src={previewItem.url}
                title={previewItem.fileName || `Audio ${previewIndex + 1}`}
                autoPlay
              />
            ) : previewItem.mediaType === "document" ? (
              <PortfolioDocumentViewer
                src={previewItem.url}
                title={previewItem.fileName || `Document ${previewIndex + 1}.pdf`}
              />
            ) : (
              <PortfolioMedia src={previewItem.url} alt={previewItem.fileName || `Gallery image ${previewIndex + 1} full size`} />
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
  const [uploadProgress, setUploadProgress] = useState("");
  const [error, setError] = useState("");
  const [viewerOpen, setViewerOpen] = useState(false);
  const documentUrl = usePortfolioMediaUrl(kind === "pdf" ? value : "");
  const fileType = FILE_TYPES[kind];
  const hasExternalValue =
    value && !value.startsWith("/.netlify/functions/portfolio-media?id=");
  const removeLabel =
    kind === "pdf" || mediaType === "document"
      ? "REMOVE PDF"
      : mediaType === "video"
        ? "REMOVE VIDEO"
        : mediaType === "audio"
          ? "REMOVE AUDIO"
          : "REMOVE IMAGE";

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");

    if (file.size > MAX_FILE_SIZE) {
      setError("Choose a file no larger than 200 MB.");
      return;
    }
    const mimeType = normalizeUploadMimeType(file);
    if (!fileType.accept.split(",").includes(mimeType)) {
      setError(`Choose a supported ${kind === "pdf" ? "PDF" : "image, video, MP3, or PDF"} file.`);
      return;
    }

    setUploading(true);
    setUploadProgress("Starting upload...");
    onUploadingChange?.(true);
    try {
      const uploaded = await uploadPortfolioMediaFile(file, (done, total, note) => {
        const pct = total > 0 ? Math.round((done / total) * 100) : 0;
        const suffix = note ? ` · ${note}` : "";
        setUploadProgress(`Uploading to Turso (${done}/${total} chunks · ${pct}%${suffix})...`);
      });
      onChange(uploaded.url);
      onMediaTypeChange?.(uploaded.mediaType);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Media upload failed.");
    } finally {
      setUploading(false);
      setUploadProgress("");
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
            ? uploadProgress || "Uploading to Turso..."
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
            ) : mediaType === "audio" ? (
              <div className="gallery-file-tile is-audio media-upload-preview">
                <span aria-hidden="true">♪</span>
                <b>MP3 AUDIO</b>
              </div>
            ) : mediaType === "document" ? (
              <div className="gallery-file-tile is-doc media-upload-preview">
                <span aria-hidden="true">PDF</span>
                <b>PDF DOCUMENT</b>
              </div>
            ) : (
              <PortfolioMedia className="media-upload-preview" src={value} alt={`${label} preview`} />
            )}
            <span>
              VIEW {mediaType === "video" ? "VIDEO" : mediaType === "audio" ? "AUDIO" : mediaType === "document" ? "DOCUMENT" : "IMAGE"}
            </span>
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
              <VideoPlayer src={value} autoPlay />
            ) : mediaType === "audio" ? (
              <PortfolioAudioPlayer src={value} title={label} autoPlay />
            ) : mediaType === "document" ? (
              <PortfolioDocumentViewer src={value} title={label} />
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
