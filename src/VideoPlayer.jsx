import React, { useEffect, useRef, useState } from "react";
import { usePortfolioMediaState } from "./PortfolioMedia.jsx";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export default function VideoPlayer({ src, autoPlay = true, className = "" }) {
  const { url: mediaUrl, error: loadError } = usePortfolioMediaState(src);
  const containerRef = useRef(null);
  const videoRef = useRef(null);

  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState("");
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    setPlaying(false);
    setPlayError("");
    setCurrentTime(0);
    setDuration(0);
  }, [mediaUrl]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !mediaUrl || !autoPlay) return;
    video.play().catch(() => {
      // Browser may block autoplay with audio; user can click Play.
      setPlaying(false);
    });
  }, [mediaUrl, autoPlay]);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || tag === "BUTTON" || tag === "A") return;
      const video = videoRef.current;
      if (!video) return;

      if (event.code === "Space" || event.key === "k" || event.key === "K") {
        event.preventDefault();
        event.stopPropagation();
        if (video.paused) video.play().catch(() => {});
        else video.pause();
      } else if (event.key === "m" || event.key === "M") {
        video.muted = !video.muted;
        setMuted(video.muted);
      } else if (event.key === "f" || event.key === "F") {
        toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const skip = (delta) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(video.duration)) return;
    video.currentTime = Math.max(0, Math.min(video.duration, video.currentTime + delta));
    setCurrentTime(video.currentTime);
  };

  const handleSeek = (event) => {
    const video = videoRef.current;
    const next = Number(event.target.value);
    if (!video || !Number.isFinite(next)) return;
    video.currentTime = next;
    setCurrentTime(next);
  };

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !muted;
    video.muted = nextMuted;
    setMuted(nextMuted);
    if (!nextMuted && video.volume === 0) {
      video.volume = 0.8;
      setVolume(0.8);
    }
  };

  const handleVolume = (event) => {
    const video = videoRef.current;
    const next = Number(event.target.value);
    if (!video) return;
    video.volume = next;
    const shouldMute = next === 0;
    video.muted = shouldMute;
    setVolume(next);
    setMuted(shouldMute);
  };

  const cycleSpeed = () => {
    const video = videoRef.current;
    const currentIndex = SPEEDS.indexOf(speed);
    const nextSpeed = SPEEDS[(currentIndex + 1) % SPEEDS.length];
    setSpeed(nextSpeed);
    if (video) video.playbackRate = nextSpeed;
  };

  const toggleLoop = () => {
    const video = videoRef.current;
    const next = !loop;
    setLoop(next);
    if (video) video.loop = next;
  };

  const toggleFullscreen = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (el.requestFullscreen) {
        await el.requestFullscreen();
      } else if (videoRef.current?.webkitEnterFullscreen) {
        videoRef.current.webkitEnterFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div
      ref={containerRef}
      className={`vp-container ${className}`.trim()}
      onClick={(event) => event.stopPropagation()}
    >
      <div className="vp-stage" onClick={togglePlay}>
        {mediaUrl ? (
          <video
            ref={videoRef}
            className="vp-video"
            src={mediaUrl}
            playsInline
            preload="auto"
            loop={loop}
            onPlay={() => {
              setPlaying(true);
              setPlayError("");
            }}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setPlayError("Could not decode or play this video file.")}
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
        ) : loadError || playError ? (
          <div className="vp-loading">{loadError || playError}</div>
        ) : (
          <div className="vp-loading">Loading video...</div>
        )}

        {mediaUrl && !playing && (
          <button
            type="button"
            className="vp-center-play"
            onClick={(event) => {
              event.stopPropagation();
              togglePlay();
            }}
            aria-label="Play video"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="6,4 20,12 6,20" />
            </svg>
          </button>
        )}
      </div>

      <div className="vp-controls">
        <div className="vp-progress-row">
          <span className="vp-time">{formatTime(currentTime)}</span>
          <input
            type="range"
            className="vp-seek"
            min="0"
            max={duration || 0}
            step="0.1"
            value={Math.min(currentTime, duration || 0)}
            onChange={handleSeek}
            aria-label="Seek video"
            style={{ "--vp-progress": `${progressPct}%` }}
          />
          <span className="vp-time">{formatTime(duration)}</span>
        </div>

        <div className="vp-buttons-row">
          <div className="vp-group">
            <button
              type="button"
              className="vp-btn vp-btn-play"
              onClick={togglePlay}
              aria-label={playing ? "Pause video" : "Play video"}
              title={playing ? "Pause (Space)" : "Play (Space)"}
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

            <button
              type="button"
              className="vp-btn"
              onClick={() => skip(-10)}
              aria-label="Back 10 seconds"
              title="Back 10 seconds"
            >
              −10s
            </button>
            <button
              type="button"
              className="vp-btn"
              onClick={() => skip(10)}
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds"
            >
              +10s
            </button>

            <div className="vp-volume">
              <button
                type="button"
                className="vp-btn vp-btn-icon"
                onClick={toggleMute}
                aria-label={muted ? "Unmute" : "Mute"}
                title={muted ? "Unmute (M)" : "Mute (M)"}
              >
                {muted || volume === 0 ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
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
            <button
              type="button"
              className="vp-btn"
              onClick={cycleSpeed}
              aria-label="Playback speed"
              title="Change playback speed"
            >
              {speed}×
            </button>
            <button
              type="button"
              className={loop ? "vp-btn is-active" : "vp-btn"}
              onClick={toggleLoop}
              aria-label="Toggle loop"
              aria-pressed={loop}
              title="Loop video"
            >
              LOOP
            </button>
            <button
              type="button"
              className="vp-btn vp-btn-icon"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
            >
              {isFullscreen ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 3v3a2 2 0 0 1-2 2H3" />
                  <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
                  <path d="M3 16h3a2 2 0 0 1 2 2v3" />
                  <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M15 3h6v6" />
                  <path d="M9 21H3v-6" />
                  <path d="M21 3l-7 7" />
                  <path d="M3 21l7-7" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
