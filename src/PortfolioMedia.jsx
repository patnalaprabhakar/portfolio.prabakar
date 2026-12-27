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
        const parts = [await first.blob()];
        for (let index = 1; index < count; index += 1) {
          const response = await fetch(`${source}${separator}chunk=${index}`);
          if (!response.ok) throw new Error(`Media chunk ${index + 1} failed to load.`);
          parts.push(await response.blob());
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
