import React, { useEffect, useRef, useState } from "react";

const RETRYABLE_MEDIA_STATUSES = new Set([429, 502, 503, 504]);

async function fetchMediaChunkWithRetry(url, maxAttempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url);
      if (RETRYABLE_MEDIA_STATUSES.has(response.status) && attempt < maxAttempts) {
        lastError = new Error(`Media request failed (${response.status}).`);
        await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, 450 * attempt));
        continue;
      }
    }
  }
  throw lastError instanceof TypeError || /failed to fetch/i.test(lastError?.message || "")
    ? new Error("Could not load media due to a network error. Please refresh and try again.")
    : lastError;
}

export function usePortfolioMediaState(source) {
  const [state, setState] = useState({
    url: source && !source.startsWith("/.netlify/functions/portfolio-media?id=") ? source : "",
    loading: Boolean(source && source.startsWith("/.netlify/functions/portfolio-media?id=")),
    error: "",
  });

  useEffect(() => {
    if (!source) {
      setState({ url: "", loading: false, error: "" });
      return;
    }
    if (!source.startsWith("/.netlify/functions/portfolio-media?id=")) {
      setState({ url: source, loading: false, error: "" });
      return;
    }

    let active = true;
    let objectUrl = "";
    const load = async () => {
      try {
        const separator = source.includes("?") ? "&" : "?";
        const first = await fetchMediaChunkWithRetry(`${source}${separator}chunk=0`);
        if (!first.ok) throw new Error(`Media request failed (${first.status}).`);
        const count = Number(first.headers.get("x-media-chunk-count") || 1);
        const contentType = first.headers.get("x-media-content-type") || first.headers.get("content-type") || "application/octet-stream";
        const parts = new Array(count);
        parts[0] = await first.blob();
        const CONCURRENCY = 3;
        for (let start = 1; start < count; start += CONCURRENCY) {
          if (!active) return;
          const batchEnd = Math.min(start + CONCURRENCY, count);
          const indices = [];
          for (let index = start; index < batchEnd; index += 1) indices.push(index);
          const blobs = await Promise.all(
            indices.map(async (index) => {
              const response = await fetchMediaChunkWithRetry(`${source}${separator}chunk=${index}`);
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
          setState({ url: objectUrl, loading: false, error: "" });
        }
      } catch (error) {
        console.error("Could not load portfolio media:", error);
        if (active) {
          setState({
            url: "",
            loading: false,
            error: error instanceof Error ? error.message : "Could not load media.",
          });
        }
      }
    };
    setState({ url: "", loading: true, error: "" });
    load();
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [source]);

  return state;
}

export function usePortfolioMediaUrl(source) {
  return usePortfolioMediaState(source).url;
}

export default function PortfolioMedia({ as = "img", src, ...props }) {
  const url = usePortfolioMediaUrl(src);
  if (!url) return null;
  return React.createElement(as, { ...props, src: url });
}

const AUDIO_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatMediaTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function PortfolioAudioPlayer({ src, title = "Audio Track", autoPlay = false }) {
  const { url, error: loadError } = usePortfolioMediaState(src);
  const audioRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
  }, [url]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !url || !autoPlay) return;
    audio.play().catch(() => setPlaying(false));
  }, [url, autoPlay]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A") return;
      const audio = audioRef.current;
      if (!audio) return;
      if (event.code === "Space" || event.key === "k" || event.key === "K") {
        event.preventDefault();
        event.stopPropagation();
        if (audio.paused) audio.play().catch(() => {});
        else audio.pause();
      } else if (event.key === "m" || event.key === "M") {
        audio.muted = !audio.muted;
        setMuted(audio.muted);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) audio.play().catch(() => {});
    else audio.pause();
  };

  const skip = (delta) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + delta));
    setCurrentTime(audio.currentTime);
  };

  const handleSeek = (event) => {
    const audio = audioRef.current;
    const next = Number(event.target.value);
    if (!audio || !Number.isFinite(next)) return;
    audio.currentTime = next;
    setCurrentTime(next);
  };

  const toggleMute = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextMuted = !muted;
    audio.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted && audio.volume === 0) {
      audio.volume = 0.8;
      setVolume(0.8);
    }
  };

  const handleVolume = (event) => {
    const audio = audioRef.current;
    const next = Number(event.target.value);
    if (!audio) return;
    audio.volume = next;
    audio.muted = next === 0;
    setVolume(next);
    setMuted(next === 0);
  };

  const cycleSpeed = () => {
    const audio = audioRef.current;
    const nextSpeed = AUDIO_SPEEDS[(AUDIO_SPEEDS.indexOf(speed) + 1) % AUDIO_SPEEDS.length];
    setSpeed(nextSpeed);
    if (audio) audio.playbackRate = nextSpeed;
  };

  const toggleLoop = () => {
    const audio = audioRef.current;
    const next = !loop;
    setLoop(next);
    if (audio) audio.loop = next;
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="media-audio-card" onClick={(event) => event.stopPropagation()}>
      <div className="media-audio-top">
        <div className="media-audio-icon" aria-hidden="true">♪</div>
        <div className="media-audio-meta">
          <span className="media-audio-kicker">MP3 / AUDIO PLAYER</span>
          <strong>{title}</strong>
        </div>
      </div>

      {url ? (
        <>
          <audio
            ref={audioRef}
            preload="auto"
            src={url}
            loop={loop}
            onPlay={() => {
              setPlaying(true);
              setPlayError("");
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setPlayError("Could not play this audio file.")}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              setDuration(e.currentTarget.duration || 0);
              e.currentTarget.playbackRate = speed;
              e.currentTarget.volume = volume;
              e.currentTarget.muted = muted;
            }}
            onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
            onVolumeChange={(e) => {
              setVolume(e.currentTarget.volume);
              setMuted(e.currentTarget.muted);
            }}
          />
          <div className="vp-controls media-audio-controls">
            <div className="vp-progress-row">
              <span className="vp-time">{formatMediaTime(currentTime)}</span>
              <input
                type="range"
                className="vp-seek"
                min="0"
                max={duration || 0}
                step="0.1"
                value={Math.min(currentTime, duration || 0)}
                onChange={handleSeek}
                aria-label="Seek audio"
                style={{ "--vp-progress": `${progressPct}%` }}
              />
              <span className="vp-time">{formatMediaTime(duration)}</span>
            </div>

            <div className="vp-buttons-row">
              <div className="vp-group">
                <button
                  type="button"
                  className="vp-btn vp-btn-play"
                  onClick={togglePlay}
                  aria-label={playing ? "Pause audio" : "Play audio"}
                >
                  {playing ? (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <rect x="6" y="4" width="4" height="16" rx="1" />
                      <rect x="14" y="4" width="4" height="16" rx="1" />
                    </svg>
                  ) : (
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                      <polygon points="6,4 20,12 6,20" />
                    </svg>
                  )}
                  <span>{playing ? "PAUSE" : "PLAY"}</span>
                </button>
                <button type="button" className="vp-btn" onClick={() => skip(-10)} aria-label="Back 10 seconds">
                  −10s
                </button>
                <button type="button" className="vp-btn" onClick={() => skip(10)} aria-label="Forward 10 seconds">
                  +10s
                </button>
                <div className="vp-volume">
                  <button type="button" className="vp-btn vp-btn-icon" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                    {muted || volume === 0 ? "🔇" : "🔊"}
                  </button>
                  <input
                    type="range"
                    className="vp-volume-slider"
                    min="0"
                    max="1"
                    step="0.05"
                    value={muted ? 0 : volume}
                    onChange={handleVolume}
                    aria-label="Volume"
                  />
                </div>
              </div>
              <div className="vp-group">
                <button type="button" className="vp-btn" onClick={cycleSpeed} aria-label="Playback speed">
                  {speed}×
                </button>
                <button
                  type="button"
                  className={loop ? "vp-btn is-active" : "vp-btn"}
                  onClick={toggleLoop}
                  aria-label="Toggle loop"
                  aria-pressed={loop}
                >
                  LOOP
                </button>
              </div>
            </div>
          </div>
          {playError && <p className="cc-error" style={{ margin: "12px 24px 0" }}>{playError}</p>}
        </>
      ) : loadError ? (
        <p className="cc-error" style={{ margin: "0 24px 24px" }}>{loadError}</p>
      ) : (
        <p className="media-audio-loading" style={{ paddingBottom: 24 }}>Loading audio...</p>
      )}
    </div>
  );
}

export function PortfolioDocumentViewer({ src, title = "Document" }) {
  const { url, error } = usePortfolioMediaState(src);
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
      ) : error ? (
        <p className="cc-error" style={{ margin: 20 }}>{error}</p>
      ) : (
        <p className="media-audio-loading" style={{ padding: 20 }}>Loading document...</p>
      )}
    </div>
  );
}
