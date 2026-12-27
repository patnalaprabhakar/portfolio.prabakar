import React, { useEffect, useState } from "react";

export function usePortfolioMediaUrl(source) {
  const [url, setUrl] = useState(source || "");

  useEffect(() => {
    if (!source) {
      setUrl("");
      return;
    }
    if (!source.startsWith("/.netlify/functions/portfolio-media?id=")) {
      setUrl(source);
      return;
    }

    let active = true;
    let objectUrl = "";
    const load = async () => {
      try {
        const separator = source.includes("?") ? "&" : "?";
        const first = await fetch(`${source}${separator}chunk=0`);
        if (!first.ok) throw new Error(`Media request failed (${first.status}).`);
        const count = Number(first.headers.get("x-media-chunk-count") || 1);
        const contentType = first.headers.get("x-media-content-type") || first.headers.get("content-type") || "application/octet-stream";
        const parts = new Array(count);
        parts[0] = await first.blob();
        const CONCURRENCY = 4;
        for (let start = 1; start < count; start += CONCURRENCY) {
          if (!active) return;
          const batchEnd = Math.min(start + CONCURRENCY, count);
          const indices = [];
          for (let index = start; index < batchEnd; index += 1) indices.push(index);
          const blobs = await Promise.all(
            indices.map(async (index) => {
              const response = await fetch(`${source}${separator}chunk=${index}`);
              if (!response.ok) throw new Error(`Media chunk ${index + 1} failed to load.`);
              return response.blob();
            }),
          );
          indices.forEach((index, offset) => {
            parts[index] = blobs[offset];
          });
        }
        if (active) {
          objectUrl = URL.createObjectURL(new Blob(parts, { type: contentType }));
          setUrl(objectUrl);
        }
      } catch (error) {
        console.error("Could not load portfolio media:", error);
      }
    };
    setUrl("");
    load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source]);

  return url;
}

export default function PortfolioMedia({ as = "img", src, ...props }) {
  const url = usePortfolioMediaUrl(src);
  if (!url) return null;
  return React.createElement(as, { ...props, src: url });
}

export function PortfolioAudioPlayer({ src, title = "Audio Track", autoPlay = false }) {
  const url = usePortfolioMediaUrl(src);
  return (
    <div className="media-audio-card" onClick={(event) => event.stopPropagation()}>
      <div className="media-audio-icon" aria-hidden="true">♪</div>
      <div className="media-audio-meta">
        <span className="media-audio-kicker">AUDIO FILE</span>
        <strong>{title}</strong>
      </div>
      {url ? (
        <audio controls autoPlay={autoPlay} preload="auto" src={url} className="media-audio-el" />
      ) : (
        <p className="media-audio-loading">Loading audio...</p>
      )}
    </div>
  );
}

export function PortfolioDocumentViewer({ src, title = "Document" }) {
  const url = usePortfolioMediaUrl(src);
  return (
    <div className="media-doc-card" onClick={(event) => event.stopPropagation()}>
      <div className="media-doc-header">
        <div>
          <span className="media-audio-kicker">PDF DOCUMENT</span>
          <strong>{title}</strong>
        </div>
        {url && (
          <a className="media-upload-current" href={url} download={title || "document.pdf"}>
            DOWNLOAD
          </a>
        )}
      </div>
      {url ? (
        <iframe className="media-document-preview" src={url} title={title} />
      ) : (
        <p className="media-audio-loading">Loading document...</p>
      )}
    </div>
  );
}
