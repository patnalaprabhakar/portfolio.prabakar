import React, { useCallback, useEffect, useRef, useState } from "react";
import CommandCenter from "./CommandCenter.jsx";
import CustomSection from "./CustomSection.jsx";
import InboxModal from "./InboxModal.jsx";
import ProjectDetailModal from "./ProjectDetailModal.jsx";
import ProjectModal from "./ProjectModal.jsx";
import PortfolioMedia, { usePortfolioMediaUrl } from "./PortfolioMedia.jsx";
import { defaultPortfolioContent } from "./portfolioContent.js";

const RETRYABLE_API_STATUSES = new Set([429, 502, 503, 504]);

async function fetchWithRetry(url, options = {}, maxAttempts = 3) {
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await fetch(url, options);
      if (RETRYABLE_API_STATUSES.has(response.status) && attempt < maxAttempts) {
        lastError = new Error(`Request failed (${response.status}).`);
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
    ? new Error("Could not reach the server. Check your internet connection and try again.")
    : lastError;
}

function ProjectVisual({ variant }) {
  return (
    <div className={`project-visual ${variant}`} aria-hidden="true">
      <div className="visual-window">
        <div className="window-bar">
          <span />
          <span />
          <span />
          <i />
        </div>
        {variant === "assistant" && (
          <div className="assistant-layout">
            <div className="visual-sidebar">
              <b />
              <span />
              <span />
              <span />
            </div>
            <div className="assistant-content">
              <b />
              <span />
              <span />
              <div className="code-panel"><i /><i /><i /><i /></div>
            </div>
          </div>
        )}
        {variant === "portfolio" && (
          <div className="portfolio-layout">
            <span>STUDIO / 01</span>
            <b>Ideas<br />into form.</b>
            <i />
          </div>
        )}
        {variant === "collaboration" && (
          <div className="collab-layout">
            <div className="collab-card"><b>Workspace</b><span /><span /><span /></div>
            <div className="collab-card small"><b>Today</b><i>04</i><span /></div>
          </div>
        )}
      </div>
      <div className="visual-index">
        {variant === "assistant" ? "01" : variant === "portfolio" ? "02" : "03"}
      </div>
    </div>
  );
}

export default function PortfolioSite({
  isAdmin = false,
  initialContent = null,
  initialCommandCenterOpen = false,
  onSignedOut,
  onChangePassword,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [cvViewerOpen, setCvViewerOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [formStatus, setFormStatus] = useState({ type: "", text: "" });
  const [formBusy, setFormBusy] = useState(false);

  const [content, setContent] = useState(initialContent ?? defaultPortfolioContent);
  const cvPreviewUrl = usePortfolioMediaUrl(content.cvUrl);
  const [contentError, setContentError] = useState("");
  const [toast, setToast] = useState("");

  const [commandOpen, setCommandOpen] = useState(isAdmin && initialCommandCenterOpen);
  const [commandTab, setCommandTab] = useState("identity");
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  const [projectModal, setProjectModal] = useState({
    open: false,
    mode: "create",
    index: -1,
    categoryName: "",
    initialProject: null,
  });
  const [projectBusy, setProjectBusy] = useState(false);
  const [projectError, setProjectError] = useState("");
  const [detailModal, setDetailModal] = useState({
    open: false,
    index: -1,
    categoryName: "",
  });

  const [inboxOpen, setInboxOpen] = useState(false);
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [inboxError, setInboxError] = useState("");

  const [signingOut, setSigningOut] = useState(false);
  const toastTimerRef = useRef(null);

  useEffect(() => () => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  useEffect(() => {
    if (initialContent) {
      setContent(initialContent);
      return;
    }
    let active = true;
    fetchWithRetry("/.netlify/functions/portfolio-content", { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || `Request failed (${response.status}).`);
        }
        if (active) setContent(result);
      })
      .catch((error) => {
        console.error("Could not load published portfolio content:", error);
        if (active) setContentError("Live portfolio updates are temporarily unavailable.");
      });
    return () => {
      active = false;
    };
  }, [initialContent]);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast("");
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const loadInbox = useCallback(async () => {
    if (!isAdmin) return;
    setInboxLoading(true);
    setInboxError("");
    try {
      const response = await fetchWithRetry("/.netlify/functions/messages", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401 && onSignedOut) {
        onSignedOut();
        return;
      }
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not load inbox.");
      }
      setMessages(Array.isArray(result.messages) ? result.messages : []);
      setUnreadCount(typeof result.unreadCount === "number" ? result.unreadCount : 0);
    } catch (error) {
      setInboxError(error.message);
    } finally {
      setInboxLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      loadInbox();
    }
  }, [isAdmin, loadInbox]);

  const closeMenu = () => setMenuOpen(false);
  const updateForm = (event) => {
    setForm({ ...form, [event.target.name]: event.target.value });
  };

  const sendMessage = async (event) => {
    event.preventDefault();
    setFormBusy(true);
    setFormStatus({ type: "", text: "" });
    try {
      const response = await fetch("/.netlify/functions/messages", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(form),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not send message.");
      }
      setForm({ name: "", email: "", message: "" });
      setFormStatus({ type: "success", text: "Message sent. I'll get back to you soon." });
      if (isAdmin) loadInbox();
    } catch (error) {
      setFormStatus({ type: "error", text: error.message });
    } finally {
      setFormBusy(false);
    }
  };

  const handleSaveContent = async (updatedContent) => {
    setSaveBusy(true);
    setSaveError("");
    try {
      const response = await fetchWithRetry("/.netlify/functions/portfolio-content", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(updatedContent),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Save failed (${response.status}).`);
      }
      setContent(result.content);
      setDetailModal({ open: false, index: -1, categoryName: "" });
      setCommandOpen(false);
      showToast("Global portfolio state applied and published.");
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setSaveBusy(false);
    }
  };

  const handleToggleRead = async (id, read) => {
    try {
      const response = await fetch("/.netlify/functions/messages", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, read }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update message.");
      setMessages(result.messages);
      setUnreadCount(result.unreadCount);
    } catch (error) {
      setInboxError(error.message);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const response = await fetch("/.netlify/functions/messages", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ markAllRead: true }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update messages.");
      setMessages(result.messages);
      setUnreadCount(result.unreadCount);
    } catch (error) {
      setInboxError(error.message);
    }
  };

  const handleDeleteMessage = async (id) => {
    try {
      const response = await fetch("/.netlify/functions/messages", {
        method: "DELETE",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete message.");
      setMessages(result.messages);
      setUnreadCount(result.unreadCount);
    } catch (error) {
      setInboxError(error.message);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      const response = await fetch("/.netlify/functions/admin-auth", {
        method: "DELETE",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result.error || `Sign-out failed (${response.status}).`);
      }
      setCommandOpen(false);
      setInboxOpen(false);
      if (onSignedOut) onSignedOut();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Could not sign out.");
    } finally {
      setSigningOut(false);
    }
  };

  const openCommandCenter = (tab = "identity") => {
    setSaveError("");
    setCommandTab(tab);
    setCommandOpen(true);
    closeMenu();
  };

  const handleCvClick = () => {
    closeMenu();
    if (content.cvUrl) {
      setCvViewerOpen(true);
    } else {
      openCommandCenter("contact");
    }
  };

  const journeyItems =
    Array.isArray(content.journey) && content.journey.length > 0
      ? content.journey
      : defaultPortfolioContent.journey;
  const expertiseGroups =
    Array.isArray(content.expertise) && content.expertise.length > 0
      ? content.expertise
      : defaultPortfolioContent.expertise;
  const fullName = content.identity?.fullName || defaultPortfolioContent.identity.fullName;
  const tagline = content.identity?.tagline || defaultPortfolioContent.identity.tagline;
  const availabilityBadge =
    content.identity?.availabilityBadge || "OPEN TO OPPORTUNITIES";
  const profileImageUrl = content.identity?.profileImageUrl || "";
  const yearsNumber = content.identity?.yearsNumber || "01";
  const yearsLabel = content.identity?.yearsLabel || "CURIOUS MIND";
  const categories = Array.isArray(content.categories) ? content.categories : [];
  const customTabs = Array.isArray(content.customTabs) ? content.customTabs : [];
  const navCustomTabs = customTabs.filter((tab) => tab?.id && tab?.label && tab.showInNav !== false);
  const socials = Array.isArray(content.socials)
    ? content.socials.filter((item) => item?.name && item?.url)
    : [];

  useEffect(() => {
    if (
      selectedCategory !== "ALL" &&
      !categories.some((cat) => cat.name === selectedCategory)
    ) {
      setSelectedCategory("ALL");
    }
  }, [categories, selectedCategory]);

  const matchesCategoryRules = (project, category) => {
    const rules = (category.filterTags ?? []).map((t) => t.trim().toUpperCase()).filter(Boolean);
    if (rules.length === 0) return true;
    const projectTags = new Set((project.tags ?? []).map((t) => t.trim().toUpperCase()));
    const negatives = rules.filter((r) => r.startsWith("!")).map((r) => r.slice(1));
    const positives = rules.filter((r) => !r.startsWith("!"));
    if (negatives.some((tag) => projectTags.has(tag))) return false;
    if (positives.length === 0) return true;
    return positives.some((tag) => projectTags.has(tag));
  };

  const resolveProjectCategory = (project) => {
    if (categories.length === 0) return "Projects";
    const explicit = (project?.category ?? "").trim().toLowerCase();
    if (explicit) {
      const exact = categories.find((cat) => cat.name.trim().toLowerCase() === explicit);
      if (exact) return exact.name;
    }
    const typeMatch = (project?.type ?? "").trim().toLowerCase();
    if (typeMatch) {
      const byType = categories.find((cat) => cat.name.trim().toLowerCase() === typeMatch);
      if (byType) return byType.name;
    }
    const specificCategories = categories.filter(
      (cat) => (cat.filterTags ?? []).some((tag) => tag.trim()),
    );
    const specificMatch = specificCategories.find((cat) => matchesCategoryRules(project, cat));
    if (specificMatch) return specificMatch.name;

    const fallback = categories.find(
      (cat) => !(cat.filterTags ?? []).some((tag) => tag.trim()),
    );
    return fallback ? fallback.name : "";
  };

  const matchesCategory = (project, category) => {
    if (!category) return true;
    return resolveProjectCategory(project).toLowerCase() === category.name.trim().toLowerCase();
  };

  const activeCategoryObj = categories.find((cat) => cat.name === selectedCategory);
  const displayedCategories =
    categories.length === 0
      ? [{ name: "Projects", filterTags: [], system: true }]
      : selectedCategory === "ALL" || !activeCategoryObj
        ? categories
        : [activeCategoryObj];

  const getSuggestedTagsForCategory = (category) => {
    const rules = (category?.filterTags ?? []).map((t) => t.trim()).filter(Boolean);
    const positives = rules.filter((r) => !r.startsWith("!"));
    if (positives.length > 0) return positives;
    return ["DESIGN"];
  };

  const openNewProject = (category) => {
    const visuals = ["assistant", "portfolio", "collaboration"];
    setProjectError("");
    setProjectModal({
      open: true,
      mode: "create",
      index: -1,
      categoryName: category?.name ?? "",
      initialProject: {
        title: "",
        type: (category?.name ?? "PROJECT").toUpperCase(),
        category: category?.name ?? "",
        description: "",
        visual: visuals[content.projects.length % visuals.length],
        imageUrl: "",
        linkUrl: "",
        tags: getSuggestedTagsForCategory(category),
      },
    });
  };

  const openCurateProject = (projectIndex, categoryName) => {
    setProjectError("");
    setProjectModal({
      open: true,
      mode: "edit",
      index: projectIndex,
      categoryName,
      initialProject: content.projects[projectIndex],
    });
  };

  const persistProjects = async (nextProjects, successMessage) => {
    setProjectBusy(true);
    setProjectError("");
    try {
      const response = await fetchWithRetry("/.netlify/functions/portfolio-content", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...content, projects: nextProjects }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || `Save failed (${response.status}).`);
      }
      setContent(result.content);
      setProjectModal((curr) => ({ ...curr, open: false }));
      showToast(successMessage);
    } catch (error) {
      setProjectError(error.message);
      showToast(error.message);
    } finally {
      setProjectBusy(false);
    }
  };

  const handleSaveProject = async (projectData) => {
    if (projectModal.mode === "create") {
      await persistProjects([...content.projects, projectData], "New project added.");
    } else if (projectModal.index >= 0) {
      const nextProjects = content.projects.map((item, idx) =>
        idx === projectModal.index ? projectData : item,
      );
      await persistProjects(nextProjects, "Project updated.");
    }
  };

  const handleDeleteProject = async (projectIndex, projectTitle) => {
    if (!window.confirm(`Delete "${projectTitle}" from the archive?`)) return;
    setDetailModal({ open: false, index: -1, categoryName: "" });
    const nextProjects = content.projects.filter((_, idx) => idx !== projectIndex);
    await persistProjects(nextProjects, "Project deleted.");
  };

  return (
    <>
      {contentError && <p className="content-error" role="status">{contentError}</p>}
      {toast && <p className="admin-toast" role="status">{toast}</p>}

      <header className={isAdmin ? "site-header is-admin-header" : "site-header"}>
        <a className="wordmark" href="#home" aria-label="Prabhakar Patnala home">
          PRABHAKAR<span>.</span>
        </a>
        <button
          className="menu-toggle"
          type="button"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
        </button>

        <div className={menuOpen ? "nav-cluster is-open" : "nav-cluster"}>
          <nav className={isAdmin ? "main-nav is-admin-nav" : "main-nav"}>
            <a href="#identity" onClick={closeMenu}>IDENTITY</a>
            <a href="#projects" onClick={closeMenu}>PROJECTS</a>
            <a href="#journey" onClick={closeMenu}>JOURNEY</a>
            <a href="#expertise" onClick={closeMenu}>EXPERTISE</a>
            {navCustomTabs.map((tab) => (
              <a key={tab.id} href={`#section-${tab.id}`} onClick={closeMenu}>
                {tab.label.toUpperCase()}
              </a>
            ))}
            <a href="#contact" onClick={closeMenu}>BROADCAST</a>
          </nav>

          {isAdmin && (
            <>
              <span className="admin-nav-divider" aria-hidden="true" />
              <div className="admin-nav-actions">
                <button
                  type="button"
                  className="admin-pill pill-cv"
                  onClick={handleCvClick}
                  title={content.cvUrl ? "Open CV" : "Set CV link in Command Center"}
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="8" y1="13" x2="16" y2="13" />
                    <line x1="8" y1="17" x2="13" y2="17" />
                  </svg>
                  <span>CV</span>
                </button>

                <button
                  type="button"
                  className="admin-pill pill-inbox"
                  onClick={() => {
                    closeMenu();
                    setInboxOpen(true);
                    loadInbox();
                  }}
                >
                  <span>INBOX</span>
                  {unreadCount > 0 && (
                    <b className="inbox-badge" aria-label={`${unreadCount} unread messages`}>
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </b>
                  )}
                </button>

                <button
                  type="button"
                  className="admin-pill-icon"
                  onClick={() => openCommandCenter("identity")}
                  aria-label="Open Command Center"
                  title="Command Center"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </button>

                <button
                  type="button"
                  className="admin-pill pill-signout"
                  onClick={handleSignOut}
                  disabled={signingOut}
                >
                  {signingOut ? "SIGNING OUT..." : "SIGN OUT"}
                </button>
              </div>
            </>
          )}
        </div>

        {!isAdmin && (
          <a className="resume-link" href="#contact"><span>↗</span> LET'S TALK</a>
        )}
      </header>

      <main>
        <section className="hero" id="home">
          <div className="hero-meta"><span /> {availabilityBadge.toUpperCase()}</div>
          <h1>
            {content.hero.first}
            <br />
            <span>{content.hero.highlighted}</span>
            <br />
            {content.hero.last}
          </h1>
          <p className="hero-description">{content.hero.description}</p>
          <div className="hero-actions">
            <a className="action-primary" href="#projects">EXPLORE WORK <span>↘</span></a>
            <a className="action-secondary" href="#contact">LET’S CONNECT <span>↗</span></a>
          </div>
          <a className="scroll-archive" href="#identity"><span /> SCROLL TO EXPLORE <span /></a>
          <div className="hero-index">PP / {new Date().getFullYear()}</div>
        </section>

        <section className="identity section-shell" id="identity">
          <div className="identity-card">
            <div className="identity-portrait">
              {profileImageUrl ? (
                <PortfolioMedia
                  className="portrait-photo"
                  src={profileImageUrl}
                  alt={fullName}
                />
              ) : (
                <>
                  <div className="portrait-orbit orbit-a" />
                  <div className="portrait-orbit orbit-b" />
                  <div className="portrait-mark">{fullName.charAt(0).toUpperCase()}<span>.</span></div>
                </>
              )}
              <div className="portrait-caption">
                <span>{tagline.toUpperCase()}</span>
                <b>{fullName}</b>
              </div>
            </div>
            <div className="identity-copy">
              <p className="eyebrow">01 — THE PERSON</p>
              <p className="identity-kicker">
                {content.identity.title.split("\n")[0]}
                <br />
                <span>{content.identity.title.split("\n").slice(1).join(" ")}</span>
              </p>
              <p className="body-copy">{content.identity.description}</p>
              <a className="text-link" href="#contact">A LITTLE MORE ABOUT ME <span>↗</span></a>
            </div>
          </div>
          <div className="identity-stats">
            <div><strong>{String(content.projects.length).padStart(2, "0")}</strong><span>FEATURED PROJECTS</span></div>
            <div><strong>{yearsNumber}</strong><span>{yearsLabel.toUpperCase()}</span></div>
            <div><strong>{String(expertiseGroups.length).padStart(2, "0")}</strong><span>SKILL MODULES</span></div>
          </div>
        </section>

        <section className="projects section-shell" id="projects">
          <div className="section-heading">
            <div>
              <p className="eyebrow">02 — SELECTED WORK</p>
              <h2>Project<br /><span>archive.</span></h2>
            </div>
            <p className="section-intro">
              A selection of things I've built and explored. Each one starts with
              a question and becomes an opportunity to make something better.
            </p>
          </div>
          {categories.length > 0 && (
            <div className="project-filter-bar" role="tablist" aria-label="Filter projects">
              <button
                type="button"
                className={selectedCategory === "ALL" ? "filter-chip is-active" : "filter-chip"}
                onClick={() => setSelectedCategory("ALL")}
              >
                ALL PROJECTS
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.name}
                  type="button"
                  className={selectedCategory === cat.name ? "filter-chip is-active" : "filter-chip"}
                  onClick={() => setSelectedCategory(cat.name)}
                >
                  {cat.name.toUpperCase()}
                </button>
              ))}
            </div>
          )}
          {displayedCategories.map((category) => {
            const groupEntries = content.projects
              .map((project, index) => ({ project, index }))
              .filter(({ project }) => matchesCategory(project, category));
            return (
              <div className="archive-category-block" key={category.name}>
                <div className="archive-category-bar">
                  <span className="archive-category-label">{category.name.toUpperCase()}</span>
                  <span className="archive-category-line" aria-hidden="true" />
                  {isAdmin && (
                    <button
                      type="button"
                      className="archive-new-entry-btn"
                      onClick={() => openNewProject(category)}
                      disabled={projectBusy}
                    >
                      + NEW ENTRY
                    </button>
                  )}
                </div>

                {groupEntries.length > 0 ? (
                  <div className="archive-card-grid">
                    {groupEntries.map(({ project, index }) => (
                      <article
                        className="archive-entry-card is-clickable"
                        key={`${project.title}-${index}`}
                        role="button"
                        tabIndex={0}
                        onClick={() =>
                          setDetailModal({ open: true, index, categoryName: category.name })
                        }
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setDetailModal({ open: true, index, categoryName: category.name });
                          }
                        }}
                      >
                        <div className="archive-card-media">
                          {project.imageUrl ? (
                              project.mediaType === "video" ? (
                                <PortfolioMedia as="video" src={project.imageUrl} muted playsInline preload="metadata" />
                              ) : project.mediaType === "audio" ? (
                                <div className="gallery-file-tile is-audio is-card">
                                  <span aria-hidden="true">♪</span>
                                  <b>AUDIO</b>
                                </div>
                              ) : project.mediaType === "document" ? (
                                <div className="gallery-file-tile is-doc is-card">
                                  <span aria-hidden="true">PDF</span>
                                  <b>DOCUMENT</b>
                                </div>
                              ) : (
                                <PortfolioMedia src={project.imageUrl} alt={project.title} loading="lazy" />
                              )
                          ) : (
                            <ProjectVisual variant={project.visual} />
                          )}
                          {project.imageUrl && project.mediaType === "video" && (
                            <span className="archive-video-badge" aria-label="Video project">
                              ▶ VIDEO
                            </span>
                          )}
                          {project.imageUrl && project.mediaType === "audio" && (
                            <span className="archive-video-badge" aria-label="Audio project">
                              ♪ AUDIO
                            </span>
                          )}
                          {project.imageUrl && project.mediaType === "document" && (
                            <span className="archive-video-badge" aria-label="Document project">
                              PDF
                            </span>
                          )}
                          {Array.isArray(project.gallery) && project.gallery.length > 0 && (
                            <span className="archive-gallery-badge" aria-label={`${project.gallery.length} additional files`}>
                              +{project.gallery.length} MORE
                            </span>
                          )}
                          {isAdmin && (
                            <div className="archive-card-actions">
                              <button
                                type="button"
                                className="archive-btn-delete"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  handleDeleteProject(index, project.title);
                                }}
                                disabled={projectBusy}
                                title={`Delete ${project.title}`}
                                aria-label={`Delete ${project.title}`}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                  <path d="M10 11v6" />
                                  <path d="M14 11v6" />
                                  <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                                </svg>
                              </button>
                              <button
                                type="button"
                                className="archive-btn-curate"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  openCurateProject(index, category.name);
                                }}
                                disabled={projectBusy}
                              >
                                CURATE
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="archive-card-body">
                          <div className="archive-card-tags">
                            {project.tags.slice(0, 4).map((tag) => (
                              <span key={tag}>{tag.toUpperCase()}</span>
                            ))}
                          </div>
                          <h3>{project.title}</h3>
                          <p>{project.description}</p>
                          <div className="archive-card-footer">
                            <span className="archive-card-meta">
                              {[project.role, project.timeline].filter(Boolean).join(" · ") ||
                                (project.type || category.name).toUpperCase()}
                            </span>
                            <span className="archive-card-cta">VIEW DETAILS ↗</span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="project-empty-filter">
                    No projects in {category.name} yet.
                    {isAdmin ? " Click + NEW ENTRY to add one." : ""}
                  </p>
                )}
              </div>
            );
          })}
        </section>

        <section className="journey section-shell" id="journey">
          <div className="section-heading journey-heading">
            <div>
              <p className="eyebrow">03 — THE JOURNEY</p>
              <h2>Work &amp; growth<span>.</span></h2>
            </div>
            <p className="section-intro">
              From early internships to hands-on design work, each step has shaped how I build thoughtful experiences.
            </p>
          </div>
          <div className="journey-cards">
            {journeyItems.map((item, index) => {
              const achievements =
                Array.isArray(item.achievements) && item.achievements.length > 0
                  ? item.achievements.filter((line) => line && line.trim())
                  : String(item.description ?? "")
                      .split("\n")
                      .map((line) => line.trim())
                      .filter(Boolean);
              const primaryHeading = item.role || item.title || item.company || "Experience";
              const subLabel = item.role ? item.company : "";
              return (
                <article className="journey-card" key={`${item.company || item.phase}-${index}`}>
                  <div className="journey-card-meta">
                    <span className="journey-card-index">{String(index + 1).padStart(2, "0")}</span>
                    <p className="journey-card-period">{item.period || item.phase || ""}</p>
                    <h3>{primaryHeading}</h3>
                    {subLabel && (
                      <p className="journey-card-company">{subLabel}</p>
                    )}
                  </div>
                  <ul className="journey-card-bullets">
                    {achievements.map((line, lineIdx) => (
                      <li key={lineIdx}>{line}</li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>

        <section className="expertise section-shell" id="expertise">
          <div className="expertise-heading">
            <p className="eyebrow">04 — WHAT I BRING</p>
            <h2>Areas of<br /><span>exploration.</span></h2>
          </div>
          <div className="expertise-grid">
            {expertiseGroups.map((group, index) => (
              <article className="expertise-group" key={`${group.title}-${index}`}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <h3>{group.title}</h3>
                <div className="skill-chips">
                  {group.skills.map((skill) => <span key={skill}>{skill}</span>)}
                </div>
              </article>
            ))}
          </div>
        </section>

        {customTabs.map((tab, idx) => (
          <CustomSection
            key={tab.id}
            tab={tab}
            sectionNumber={5 + idx}
            isAdmin={isAdmin}
            onEdit={(tabId) => openCommandCenter(tabId)}
          />
        ))}

        <section className="contact section-shell" id="contact">
          <div className="contact-heading">
            <p className="eyebrow">{String(5 + customTabs.length).padStart(2, "0")} — YOUR TURN</p>
            <h2>Have something<br /><span>in mind?</span></h2>
            <p className="section-intro">
              A project, a question, or just want to say hello? Send a note and
              let's start a conversation.
            </p>
            <a className="contact-email" href={`mailto:${content.contactEmail}`}>
              {content.contactEmail.toUpperCase()} <span>↗</span>
            </a>
            {content.contactPhone && (
              <a className="contact-phone" href={`tel:${content.contactPhone.replace(/[^\d+]/g, "")}`}>
                {content.contactPhone} <span>↗</span>
              </a>
            )}
            {socials.length > 0 && (
              <div className="contact-socials">
                {socials.map((item) => (
                  <a
                    key={item.name}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {item.name.toUpperCase()} <span>↗</span>
                  </a>
                ))}
              </div>
            )}
          </div>
          <form className="contact-form" onSubmit={sendMessage}>
            <label>
              YOUR NAME
              <input
                name="name"
                type="text"
                placeholder="Name"
                value={form.name}
                onChange={updateForm}
                maxLength="100"
                required
              />
            </label>
            <label>
              EMAIL ADDRESS
              <input
                name="email"
                type="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={updateForm}
                maxLength="254"
                required
              />
            </label>
            <label>
              YOUR MESSAGE
              <textarea
                name="message"
                placeholder="Tell me what you have in mind..."
                value={form.message}
                onChange={updateForm}
                maxLength="2000"
                required
                rows="3"
              />
            </label>
            {formStatus.text && (
              <p
                className={formStatus.type === "error" ? "admin-error" : "admin-success"}
                role="status"
              >
                {formStatus.text}
              </p>
            )}
            <button type="submit" disabled={formBusy}>
              {formBusy ? "SENDING..." : "SEND A MESSAGE"} <span>↗</span>
            </button>
          </form>
        </section>
      </main>

      <footer className="site-footer">
        <a className="wordmark" href="#home">PRABHAKAR<span>.</span></a>
        <p>DESIGNED WITH INTENTION. BUILT WITH CURIOSITY.</p>
        <a href="/admin" className="admin-entry">ADMIN</a>
        <a href="#home">BACK TO TOP ↑</a>
      </footer>

      <ProjectDetailModal
        open={detailModal.open}
        project={detailModal.index >= 0 ? content.projects[detailModal.index] : null}
        categoryName={detailModal.categoryName}
        isAdmin={isAdmin}
        onClose={() => setDetailModal({ open: false, index: -1, categoryName: "" })}
        onCurate={() => {
          if (detailModal.index >= 0) {
            openCurateProject(detailModal.index, detailModal.categoryName);
          }
        }}
        ProjectVisual={ProjectVisual}
      />

      {cvViewerOpen && content.cvUrl && (
        <div
          className="media-viewer-backdrop cv-viewer-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="CV document preview"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCvViewerOpen(false);
          }}
        >
          <div className="cv-viewer-panel">
            <div className="cv-viewer-actions">
              <a className="media-upload-current" href={cvPreviewUrl || undefined} download>
                DOWNLOAD CV
              </a>
              <button type="button" className="media-viewer-close" onClick={() => setCvViewerOpen(false)}>
                CLOSE
              </button>
            </div>
            {cvPreviewUrl ? (
              <iframe src={cvPreviewUrl} title="CV preview" />
            ) : (
              <p className="cc-helper">Loading CV preview...</p>
            )}
          </div>
        </div>
      )}

      {isAdmin && (
        <>
          <CommandCenter
            open={commandOpen}
            initialTab={commandTab}
            content={content}
            onClose={() => setCommandOpen(false)}
            onSave={handleSaveContent}
            busy={saveBusy}
            error={saveError}
            onChangePassword={onChangePassword}
          />
          <InboxModal
            open={inboxOpen}
            messages={messages}
            unreadCount={unreadCount}
            loading={inboxLoading}
            error={inboxError}
            onClose={() => setInboxOpen(false)}
            onToggleRead={handleToggleRead}
            onMarkAllRead={handleMarkAllRead}
            onDelete={handleDeleteMessage}
            onRefresh={loadInbox}
          />
          <ProjectModal
            open={projectModal.open}
            mode={projectModal.mode}
            initialProject={projectModal.initialProject}
            categoryName={projectModal.categoryName}
            categories={categories}
            busy={projectBusy}
            error={projectError}
            onClose={() => setProjectModal((curr) => ({ ...curr, open: false }))}
            onSave={handleSaveProject}
          />
        </>
      )}
    </>
  );
}
