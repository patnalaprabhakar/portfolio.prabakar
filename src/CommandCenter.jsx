import React, { useEffect, useState } from "react";
import MediaUploadField from "./MediaUploadField.jsx";
import PasswordInput from "./PasswordInput.jsx";

const CUSTOM_TAB_PRESETS = [
  {
    label: "Certifications",
    eyebrow: "CREDENTIALS",
    heading: "Certifications",
    description: "Verified credentials, courses, and professional certifications.",
    layout: "cards",
  },
  {
    label: "Awards",
    eyebrow: "RECOGNITION",
    heading: "Awards & Honors",
    description: "Notable recognitions and milestones across my work.",
    layout: "timeline",
  },
  {
    label: "Education",
    eyebrow: "ACADEMICS",
    heading: "Education",
    description: "Academic background and foundational training.",
    layout: "timeline",
  },
  {
    label: "Testimonials",
    eyebrow: "KIND WORDS",
    heading: "Testimonials",
    description: "Feedback from teams, mentors, and collaborators.",
    layout: "cards",
  },
  {
    label: "Achievements",
    eyebrow: "HIGHLIGHTS",
    heading: "Achievements",
    description: "Key achievements grouped by focus area.",
    layout: "tags",
  },
];

function isValidOptionalUrl(value, allowMailAndTel = false) {
  const trimmed = (value ?? "").trim();
  if (!trimmed || trimmed.startsWith("/")) return true;
  try {
    const parsed = new URL(trimmed);
    const allowed = allowMailAndTel
      ? ["https:", "http:", "mailto:", "tel:"]
      : ["https:", "http:"];
    return allowed.includes(parsed.protocol);
  } catch {
    return false;
  }
}

const SYSTEM_TABS = [
  { id: "identity", label: "Identity" },
  { id: "timeline", label: "Timeline" },
  { id: "skills", label: "Skills" },
  { id: "panels", label: "Panels" },
  { id: "archive", label: "Archive" },
  { id: "contact", label: "Contact" },
  { id: "account", label: "Account" },
];

export default function CommandCenter({
  open,
  initialTab = "identity",
  content,
  onClose,
  onSave,
  busy,
  error,
  onChangePassword,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [draft, setDraft] = useState(content);
  const [localError, setLocalError] = useState("");
  const [mediaUploading, setMediaUploading] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(structuredClone(content));
      setActiveTab(initialTab);
      setLocalError("");
      setMediaUploading(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage("");
      setPasswordError("");
    }
  }, [open, initialTab, content]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event) => {
      if (event.key === "Escape" && !busy && !mediaUploading) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, busy, mediaUploading, onClose]);

  if (!open) return null;

  const customTabs = Array.isArray(draft.customTabs) ? draft.customTabs : [];
  const categories = Array.isArray(draft.categories) ? draft.categories : [];
  const socials = Array.isArray(draft.socials) ? draft.socials : [];
  const journey = Array.isArray(draft.journey) ? draft.journey : [];
  const expertise = Array.isArray(draft.expertise) ? draft.expertise : [];
  const panelTitle = draft.commandCenter?.title || "Command Center";
  const panelSubtitle = draft.commandCenter?.subtitle || "Global Portfolio Logic";

  const moveItem = (list, from, to) => {
    if (to < 0 || to >= list.length) return list;
    const copy = [...list];
    const [item] = copy.splice(from, 1);
    copy.splice(to, 0, item);
    return copy;
  };

  // Identity
  const updateIdentity = (field, value) => {
    setDraft((curr) => ({
      ...curr,
      identity: { ...curr.identity, [field]: value },
    }));
  };

  // Timeline
  const addTimelineNode = () => {
    setDraft((curr) => ({
      ...curr,
      journey: [
        ...curr.journey,
        {
          company: "New Company",
          role: "Role Title",
          period: "01/2026–Present",
          phase: "01/2026–Present",
          title: "Role Title at New Company",
          description: "Describe a key outcome or responsibility",
          achievements: ["Describe a key outcome or responsibility"],
        },
      ],
    }));
  };

  const updateTimeline = (index, field, value) => {
    setDraft((curr) => ({
      ...curr,
      journey: curr.journey.map((item, i) => {
        if (i !== index) return item;
        if (field === "achievementsText") {
          return {
            ...item,
            description: value,
            achievements: value.split("\n"),
          };
        }
        const next = { ...item, [field]: value };
        if (field === "period") next.phase = value;
        if (field === "company" || field === "role") {
          const c = field === "company" ? value : item.company;
          const r = field === "role" ? value : item.role;
          next.title = r && c ? `${r} at ${c}` : r || c || item.title;
        }
        return next;
      }),
    }));
  };

  const duplicateTimeline = (index) => {
    setDraft((curr) => {
      const target = curr.journey[index];
      if (!target || curr.journey.length >= 12) return curr;
      const copy = [...curr.journey];
      copy.splice(index + 1, 0, structuredClone(target));
      return { ...curr, journey: copy };
    });
  };

  const removeTimeline = (index) => {
    setDraft((curr) => ({
      ...curr,
      journey: curr.journey.filter((_, i) => i !== index),
    }));
  };

  // Skills
  const addSkillModule = () => {
    setDraft((curr) => ({
      ...curr,
      expertise: [...curr.expertise, { title: "New Skill Module", skills: ["Skill 1", "Skill 2"] }],
    }));
  };

  const updateSkillModule = (index, field, value) => {
    setDraft((curr) => ({
      ...curr,
      expertise: curr.expertise.map((group, i) =>
        i === index ? { ...group, [field]: value } : group,
      ),
    }));
  };

  const duplicateSkillModule = (index) => {
    setDraft((curr) => {
      const target = curr.expertise[index];
      if (!target || curr.expertise.length >= 12) return curr;
      const copy = [...curr.expertise];
      copy.splice(index + 1, 0, structuredClone(target));
      return { ...curr, expertise: copy };
    });
  };

  const removeSkillModule = (index) => {
    setDraft((curr) => ({
      ...curr,
      expertise: curr.expertise.filter((_, i) => i !== index),
    }));
  };

  // Custom tabs (Panels)
  const addCustomTab = (preset = null) => {
    if (customTabs.length >= 6) return;
    const baseSlug = (preset?.label || "custom")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const id = `${baseSlug || "custom"}_${Date.now().toString(36)}`;
    const newTab = {
      id,
      label: preset?.label || "New Tab",
      eyebrow: preset?.eyebrow || "",
      heading: preset?.heading || preset?.label || "New Section",
      description: preset?.description || "",
      layout: preset?.layout || "cards",
      showInNav: true,
      notes: "",
      items: [],
    };
    setDraft((curr) => ({
      ...curr,
      customTabs: [...(curr.customTabs ?? []), newTab],
    }));
    setActiveTab(id);
  };

  const updateCustomTab = (index, field, value) => {
    setDraft((curr) => ({
      ...curr,
      customTabs: (curr.customTabs ?? []).map((tab, i) =>
        i === index ? { ...tab, [field]: value } : tab,
      ),
    }));
  };

  const addCustomTabItem = (tabIndex) => {
    setDraft((curr) => ({
      ...curr,
      customTabs: (curr.customTabs ?? []).map((tab, i) => {
        if (i !== tabIndex) return tab;
        const items = Array.isArray(tab.items) ? tab.items : [];
        if (items.length >= 24) return tab;
        return {
          ...tab,
          items: [
            ...items,
            {
              title: "",
              category: "",
              subtitle: "",
              period: "",
              description: "",
              imageUrl: "",
              mediaType: "image",
              linkUrl: "",
              fileName: "",
            },
          ],
        };
      }),
    }));
  };

  const updateCustomTabItem = (tabIndex, itemIndex, field, value) => {
    setDraft((curr) => ({
      ...curr,
      customTabs: (curr.customTabs ?? []).map((tab, i) => {
        if (i !== tabIndex) return tab;
        return {
          ...tab,
          items: (tab.items ?? []).map((item, j) =>
            j === itemIndex ? { ...item, [field]: value } : item,
          ),
        };
      }),
    }));
  };

  const duplicateCustomTabItem = (tabIndex, itemIndex) => {
    setDraft((curr) => ({
      ...curr,
      customTabs: (curr.customTabs ?? []).map((tab, i) => {
        if (i !== tabIndex) return tab;
        const items = Array.isArray(tab.items) ? [...tab.items] : [];
        if (!items[itemIndex] || items.length >= 24) return tab;
        items.splice(itemIndex + 1, 0, structuredClone(items[itemIndex]));
        return { ...tab, items };
      }),
    }));
  };

  const moveCustomTabItem = (tabIndex, from, to) => {
    setDraft((curr) => ({
      ...curr,
      customTabs: (curr.customTabs ?? []).map((tab, i) => {
        if (i !== tabIndex) return tab;
        return { ...tab, items: moveItem(tab.items ?? [], from, to) };
      }),
    }));
  };

  const removeCustomTabItem = (tabIndex, itemIndex) => {
    setDraft((curr) => ({
      ...curr,
      customTabs: (curr.customTabs ?? []).map((tab, i) => {
        if (i !== tabIndex) return tab;
        return { ...tab, items: (tab.items ?? []).filter((_, j) => j !== itemIndex) };
      }),
    }));
  };

  const removeCustomTab = (index) => {
    setDraft((curr) => {
      const removed = (curr.customTabs ?? [])[index];
      if (removed && activeTab === removed.id) setActiveTab("panels");
      return {
        ...curr,
        customTabs: (curr.customTabs ?? []).filter((_, i) => i !== index),
      };
    });
  };

  // Archive: labels, categories, projects
  const updateCommandLabel = (field, value) => {
    setDraft((curr) => ({
      ...curr,
      commandCenter: { ...(curr.commandCenter ?? {}), [field]: value },
    }));
  };

  const addCategory = () => {
    setDraft((curr) => ({
      ...curr,
      categories: [
        ...(curr.categories ?? []),
        { name: "New category", filterTags: [], system: false },
      ],
    }));
  };

  const updateCategory = (index, field, value) => {
    setDraft((curr) => ({
      ...curr,
      categories: (curr.categories ?? []).map((cat, i) =>
        i === index ? { ...cat, [field]: value } : cat,
      ),
    }));
  };

  const removeCategory = (index) => {
    setDraft((curr) => ({
      ...curr,
      categories: (curr.categories ?? []).filter((_, i) => i !== index),
    }));
  };

  // Socials
  const addSocial = () => {
    setDraft((curr) => ({
      ...curr,
      socials: [...(curr.socials ?? []), { name: "Website", url: "" }],
    }));
  };

  const updateSocial = (index, field, value) => {
    setDraft((curr) => ({
      ...curr,
      socials: (curr.socials ?? []).map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    }));
  };

  const removeSocial = (index) => {
    setDraft((curr) => ({
      ...curr,
      socials: (curr.socials ?? []).filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLocalError("");
    if (mediaUploading) {
      setLocalError("Wait for the media upload to finish before applying changes.");
      return;
    }

    const sanitized = {
      ...draft,
      journey: journey.map((item) => {
        const lines = (
          Array.isArray(item.achievements)
            ? item.achievements
            : String(item.description ?? "").split("\n")
        )
          .map((l) => l.trim())
          .filter(Boolean);
        return {
          ...item,
          achievements: lines,
          description: lines.join("\n"),
        };
      }),
      expertise: expertise.map((group) => ({
        ...group,
        skills: group.skills.map((s) => s.trim()).filter(Boolean),
      })),
      categories: categories.map((cat) => ({
        ...cat,
        filterTags: cat.filterTags.map((t) => t.trim()).filter(Boolean),
      })),
      socials: socials.filter((s) => s.name.trim()),
      customTabs: customTabs.map((tab) => ({
        ...tab,
        label: (tab.label ?? "").trim(),
        eyebrow: (tab.eyebrow ?? "").trim(),
        heading: (tab.heading ?? "").trim(),
        description: (tab.description ?? "").trim(),
        layout:
          tab.layout === "timeline" || tab.layout === "tags" ? tab.layout : "cards",
        showInNav: tab.showInNav !== false,
        notes: (tab.notes ?? "").trim(),
        items: (Array.isArray(tab.items) ? tab.items : []).map((item) => ({
          ...item,
          title: (item.title ?? "").trim(),
          category: (item.category ?? "").trim(),
          subtitle: (item.subtitle ?? "").trim(),
          period: (item.period ?? "").trim(),
          description: (item.description ?? "").trim(),
          imageUrl: (item.imageUrl ?? "").trim(),
          linkUrl: (item.linkUrl ?? "").trim(),
          mediaType: ["image", "video", "audio", "document"].includes(item.mediaType)
            ? item.mediaType
            : "image",
        })),
      })),
    };

    if (sanitized.journey.some((j) => j.achievements.length === 0)) {
      setActiveTab("timeline");
      setLocalError("Each timeline card needs at least one achievement line.");
      return;
    }
    if (sanitized.expertise.some((g) => g.skills.length === 0)) {
      setActiveTab("skills");
      setLocalError("Each skill module needs at least one skill.");
      return;
    }
    for (const s of sanitized.socials) {
      if (!isValidOptionalUrl(s.url, true)) {
        setActiveTab("contact");
        setLocalError(`Social link for "${s.name}" must start with https://, http://, mailto:, or tel:.`);
        return;
      }
    }
    for (const tab of sanitized.customTabs) {
      if (!tab.label) {
        setActiveTab(tab.id);
        setLocalError("Give each custom tab a label.");
        return;
      }
      for (const item of tab.items) {
        if (!item.title) {
          setActiveTab(tab.id);
          setLocalError(`Every entry in "${tab.label}" needs a title.`);
          return;
        }
        if (!isValidOptionalUrl(item.linkUrl)) {
          setActiveTab(tab.id);
          setLocalError(`Link URL for "${item.title}" in "${tab.label}" must start with https:// or http://.`);
          return;
        }
      }
    }
    await onSave(sanitized);
  };

  const bioLength = (draft.identity?.description ?? "").length;
  const shownError = localError || error;
  const activeCustomTabIndex = customTabs.findIndex((t) => t.id === activeTab);

  return (
    <div
      className="cc-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy && !mediaUploading) onClose();
      }}
    >
      <form className="cc-modal cc-modal-wide" onSubmit={handleSubmit}>
        <div className="cc-header">
          <div className="cc-brand">
            <div className="cc-icon-badge" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
                <line x1="6" y1="4" x2="6" y2="20" />
                <circle cx="6" cy="9" r="2" fill="#00b87a" />
                <line x1="12" y1="4" x2="12" y2="20" />
                <circle cx="12" cy="15" r="2" fill="#00b87a" />
                <line x1="18" y1="4" x2="18" y2="20" />
                <circle cx="18" cy="11" r="2" fill="#00b87a" />
              </svg>
            </div>
            <div>
              <h2 id="cc-title">{panelTitle}</h2>
              <p className="cc-subtitle">{panelSubtitle.toUpperCase()}</p>
            </div>
          </div>
          <button
            type="button"
            className="cc-close"
            onClick={onClose}
            disabled={busy || mediaUploading}
            aria-label="Close Command Center"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <nav className="cc-tabs" role="tablist" aria-label="Command Center sections">
          {SYSTEM_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={activeTab === tab.id ? "cc-tab is-active" : "cc-tab"}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label.toUpperCase()}
            </button>
          ))}
          {customTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={activeTab === tab.id ? "cc-tab is-active" : "cc-tab"}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label.toUpperCase()}
            </button>
          ))}
        </nav>

        <div className="cc-body">
          {shownError && <p className="cc-error" role="alert">{shownError}</p>}

          {activeTab === "account" && (
            <div className="cc-panel">
              <p className="cc-section-kicker">ADMIN ACCOUNT</p>
              <p className="cc-field-hint">
                Change the Firebase email/password sign-in password. Enter the current password to verify the account; Google sign-in is not used here.
              </p>
              {passwordError && <p className="cc-error" role="alert">{passwordError}</p>}
              {passwordMessage && <p className="admin-success" role="status">{passwordMessage}</p>}
              <label className="cc-field">
                <span>CURRENT PASSWORD</span>
                <PasswordInput autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
              </label>
              <label className="cc-field">
                <span>NEW PASSWORD</span>
                <PasswordInput autoComplete="new-password" minLength={6} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
              </label>
              <label className="cc-field">
                <span>CONFIRM NEW PASSWORD</span>
                <PasswordInput autoComplete="new-password" minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
              </label>
              <button
                type="button"
                className="cc-btn-apply"
                disabled={passwordBusy || !currentPassword || !newPassword || !confirmPassword || !onChangePassword}
                onClick={async () => {
                  setPasswordError("");
                  setPasswordMessage("");
                  if (newPassword.length < 6) {
                    setPasswordError("Choose a new password with at least 6 characters.");
                    return;
                  }
                  if (newPassword !== confirmPassword) {
                    setPasswordError("The new password and confirmation do not match.");
                    return;
                  }
                  if (!onChangePassword) {
                    setPasswordError("Password updates are unavailable in this session.");
                    return;
                  }
                  setPasswordBusy(true);
                  try {
                    const message = await onChangePassword({ currentPassword, newPassword });
                    setPasswordMessage(message);
                    setCurrentPassword("");
                    setNewPassword("");
                    setConfirmPassword("");
                  } catch (changeError) {
                    setPasswordError(changeError.message || "Could not update the password.");
                  } finally {
                    setPasswordBusy(false);
                  }
                }}
              >
                {passwordBusy ? "UPDATING PASSWORD..." : "UPDATE PASSWORD"}
              </button>
            </div>
          )}

          {/* ===== TAB 1: IDENTITY ===== */}
          {activeTab === "identity" && (
            <div className="cc-panel">
              <div className="cc-grid-2">
                <label className="cc-field">
                  <span>FULL NAME</span>
                  <input
                    type="text"
                    value={draft.identity.fullName ?? ""}
                    onChange={(e) => updateIdentity("fullName", e.target.value)}
                    maxLength="80"
                    required
                  />
                </label>
                <label className="cc-field">
                  <span>PROFESSIONAL TAGLINE</span>
                  <input
                    type="text"
                    value={draft.identity.tagline ?? ""}
                    onChange={(e) => updateIdentity("tagline", e.target.value)}
                    maxLength="80"
                    required
                  />
                </label>
              </div>

              <label className="cc-field">
                <div className="cc-label-row">
                  <span>BIOGRAPHY</span>
                  <span className="cc-bio-meta">{bioLength} / 1000</span>
                </div>
                <textarea
                  rows="5"
                  value={draft.identity.description}
                  onChange={(e) => updateIdentity("description", e.target.value)}
                  maxLength="1000"
                  required
                />
              </label>

              <div className="cc-grid-2">
                <label className="cc-field">
                  <span>AVAILABILITY BADGE</span>
                  <input
                    type="text"
                    value={draft.identity.availabilityBadge ?? ""}
                    onChange={(e) => updateIdentity("availabilityBadge", e.target.value)}
                    placeholder="Open for Creative Direction"
                    maxLength="60"
                  />
                </label>
                <MediaUploadField
                  label="PROFILE IMAGE"
                  kind="image"
                  value={draft.identity.profileImageUrl ?? ""}
                  onChange={(value) => updateIdentity("profileImageUrl", value)}
                  onUploadingChange={setMediaUploading}
                />
              </div>

              <div className="cc-grid-2">
                <label className="cc-field">
                  <span>ELITE YEARS NUMBER</span>
                  <input
                    type="text"
                    value={draft.identity.yearsNumber ?? ""}
                    onChange={(e) => updateIdentity("yearsNumber", e.target.value)}
                    placeholder="1"
                    maxLength="16"
                  />
                </label>
                <label className="cc-field">
                  <span>ELITE YEARS LABEL</span>
                  <input
                    type="text"
                    value={draft.identity.yearsLabel ?? ""}
                    onChange={(e) => updateIdentity("yearsLabel", e.target.value)}
                    placeholder="one year"
                    maxLength="40"
                  />
                </label>
              </div>

              <MediaUploadField
                label="RESUME / CV PDF"
                kind="pdf"
                value={draft.cvUrl ?? ""}
                onChange={(value) => setDraft((curr) => ({ ...curr, cvUrl: value }))}
                onUploadingChange={setMediaUploading}
              />
            </div>
          )}

          {/* ===== TAB 2: TIMELINE ===== */}
          {activeTab === "timeline" && (
            <div className="cc-panel">
              <button
                type="button"
                className="cc-dashed-add"
                onClick={addTimelineNode}
                disabled={journey.length >= 12}
              >
                + APPEND HISTORY NODE
              </button>

              {journey.map((item, index) => {
                const achievementsValue = Array.isArray(item.achievements)
                  ? item.achievements.join("\n")
                  : item.description ?? "";
                return (
                  <div className="cc-node-card" key={index}>
                    <div className="cc-node-actions">
                      <button
                        type="button"
                        className="cc-circle-btn is-muted"
                        onClick={() =>
                          setDraft((curr) => ({
                            ...curr,
                            journey: moveItem(curr.journey, index, index - 1),
                          }))
                        }
                        disabled={index === 0}
                        title="Move up"
                        aria-label="Move node up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="cc-circle-btn is-muted"
                        onClick={() =>
                          setDraft((curr) => ({
                            ...curr,
                            journey: moveItem(curr.journey, index, index + 1),
                          }))
                        }
                        disabled={index === journey.length - 1}
                        title="Move down"
                        aria-label="Move node down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="cc-circle-btn is-emerald"
                        onClick={() => duplicateTimeline(index)}
                        disabled={journey.length >= 12}
                        title="Duplicate node"
                        aria-label="Duplicate node"
                      >
                        ✦
                      </button>
                      <button
                        type="button"
                        className="cc-circle-btn is-danger"
                        onClick={() => removeTimeline(index)}
                        disabled={journey.length <= 1}
                        title="Remove node"
                        aria-label="Remove node"
                      >
                        ×
                      </button>
                    </div>

                    <div className="cc-grid-3 cc-underline-row">
                      <label className="cc-underline-field">
                        <span>COMPANY</span>
                        <input
                          type="text"
                          className="is-strong"
                          value={item.company ?? ""}
                          onChange={(e) => updateTimeline(index, "company", e.target.value)}
                          maxLength="80"
                          required
                        />
                      </label>
                      <label className="cc-underline-field">
                        <span>ROLE</span>
                        <input
                          type="text"
                          value={item.role ?? item.title ?? ""}
                          onChange={(e) => updateTimeline(index, "role", e.target.value)}
                          maxLength="80"
                          required
                        />
                      </label>
                      <label className="cc-underline-field">
                        <span>PERIOD</span>
                        <input
                          type="text"
                          className="is-mono-blue"
                          value={item.period ?? item.phase ?? ""}
                          onChange={(e) => updateTimeline(index, "period", e.target.value)}
                          maxLength="40"
                          required
                        />
                      </label>
                    </div>

                    <label className="cc-field cc-tight">
                      <span>ACHIEVEMENTS (NEWLINE SEPARATED)</span>
                      <textarea
                        rows="4"
                        value={achievementsValue}
                        onChange={(e) =>
                          updateTimeline(index, "achievementsText", e.target.value)
                        }
                        required
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          )}

          {/* ===== TAB 3: SKILLS ===== */}
          {activeTab === "skills" && (
            <div className="cc-panel">
              <button
                type="button"
                className="cc-dashed-add"
                onClick={addSkillModule}
                disabled={expertise.length >= 12}
              >
                + REGISTER SKILL MODULE
              </button>

              <div className="cc-grid-2 cc-skills-grid">
                {expertise.map((group, index) => (
                  <div className="cc-skill-card" key={index}>
                    <div className="cc-skill-head">
                      <input
                        type="text"
                        className="cc-skill-title-input"
                        value={group.title}
                        onChange={(e) => updateSkillModule(index, "title", e.target.value)}
                        maxLength="60"
                        required
                        aria-label="Skill module title"
                      />
                      <div className="cc-inline-btns">
                        <button
                          type="button"
                          className="cc-icon-inline is-emerald"
                          onClick={() => duplicateSkillModule(index)}
                          disabled={expertise.length >= 12}
                          title="Duplicate module"
                          aria-label="Duplicate skill module"
                        >
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          className="cc-icon-inline is-danger"
                          onClick={() => removeSkillModule(index)}
                          disabled={expertise.length <= 1}
                          title="Remove module"
                          aria-label="Remove skill module"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows="4"
                      className="cc-skill-textarea"
                      value={group.skills.join(", ")}
                      onChange={(e) =>
                        updateSkillModule(index, "skills", e.target.value.split(","))
                      }
                      placeholder="Comma-separated skills..."
                      required
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===== TAB 4: PANELS ===== */}
          {activeTab === "panels" && (
            <div className="cc-panel">
              <div className="cc-node-card">
                <div className="cc-panels-head">
                  <div>
                    <p className="cc-section-kicker">COMMAND CENTER TABS</p>
                    <p className="cc-helper">
                      Add more tabs next to Identity, Timeline, Skills, Archive, and Contact. Custom tabs can be renamed, reordered, opened, and removed.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cc-emerald-pill-btn"
                    onClick={() => addCustomTab()}
                    disabled={customTabs.length >= 6}
                  >
                    + ADD TAB
                  </button>
                </div>

                <div className="cc-preset-row">
                  <span className="cc-preset-label">QUICK ADD:</span>
                  {CUSTOM_TAB_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className="cc-chip-btn"
                      disabled={customTabs.length >= 6}
                      onClick={() => addCustomTab(preset)}
                    >
                      + {preset.label.toUpperCase()}
                    </button>
                  ))}
                </div>

                <div className="cc-tab-manager-list">
                  {SYSTEM_TABS.map((tab) => (
                    <div className="cc-tab-row" key={tab.id}>
                      <div>
                        <strong>{tab.label}</strong>
                        <span>SYSTEM TAB</span>
                      </div>
                      <button
                        type="button"
                        className="cc-blue-pill-btn"
                        onClick={() => setActiveTab(tab.id)}
                      >
                        OPEN
                      </button>
                    </div>
                  ))}

                  {customTabs.map((tab, index) => (
                    <div className="cc-tab-row is-custom" key={tab.id}>
                      <div className="cc-custom-tab-name">
                        <input
                          type="text"
                          value={tab.label}
                          onChange={(e) => updateCustomTab(index, "label", e.target.value)}
                          maxLength="32"
                          aria-label="Custom tab name"
                          required
                        />
                        <span>CUSTOM TAB</span>
                      </div>
                      <div className="cc-inline-btns">
                        <button
                          type="button"
                          className="cc-circle-btn is-muted"
                          onClick={() =>
                            setDraft((curr) => ({
                              ...curr,
                              customTabs: moveItem(curr.customTabs ?? [], index, index - 1),
                            }))
                          }
                          disabled={index === 0}
                          aria-label="Move tab up"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="cc-circle-btn is-muted"
                          onClick={() =>
                            setDraft((curr) => ({
                              ...curr,
                              customTabs: moveItem(curr.customTabs ?? [], index, index + 1),
                            }))
                          }
                          disabled={index === customTabs.length - 1}
                          aria-label="Move tab down"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="cc-blue-pill-btn"
                          onClick={() => setActiveTab(tab.id)}
                        >
                          OPEN
                        </button>
                        <button
                          type="button"
                          className="cc-circle-btn is-danger"
                          onClick={() => removeCustomTab(index)}
                          aria-label="Remove tab"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="cc-node-card">
                <p className="cc-section-kicker">HERO &amp; SECTION HEADLINES</p>
                <div className="cc-grid-3">
                  <label className="cc-field">
                    <span>HERO FIRST LINE</span>
                    <input
                      type="text"
                      value={draft.hero.first}
                      onChange={(e) =>
                        setDraft((curr) => ({
                          ...curr,
                          hero: { ...curr.hero, first: e.target.value },
                        }))
                      }
                      maxLength="60"
                      required
                    />
                  </label>
                  <label className="cc-field">
                    <span>HERO HIGHLIGHT</span>
                    <input
                      type="text"
                      value={draft.hero.highlighted}
                      onChange={(e) =>
                        setDraft((curr) => ({
                          ...curr,
                          hero: { ...curr.hero, highlighted: e.target.value },
                        }))
                      }
                      maxLength="60"
                      required
                    />
                  </label>
                  <label className="cc-field">
                    <span>HERO LAST LINE</span>
                    <input
                      type="text"
                      value={draft.hero.last}
                      onChange={(e) =>
                        setDraft((curr) => ({
                          ...curr,
                          hero: { ...curr.hero, last: e.target.value },
                        }))
                      }
                      maxLength="60"
                      required
                    />
                  </label>
                </div>
                <label className="cc-field">
                  <span>HERO INTRODUCTION</span>
                  <textarea
                    rows="2"
                    value={draft.hero.description}
                    onChange={(e) =>
                      setDraft((curr) => ({
                        ...curr,
                        hero: { ...curr.hero, description: e.target.value },
                      }))
                    }
                    maxLength="500"
                    required
                  />
                </label>
                <label className="cc-field">
                  <span>IDENTITY HEADLINE</span>
                  <textarea
                    rows="2"
                    value={draft.identity.title}
                    onChange={(e) => updateIdentity("title", e.target.value)}
                    maxLength="120"
                    required
                  />
                </label>
              </div>
            </div>
          )}

          {/* ===== TAB 5: ARCHIVE ===== */}
          {activeTab === "archive" && (
            <div className="cc-panel">
              <div className="cc-node-card">
                <p className="cc-section-kicker">COMMAND CENTER LABELS</p>
                <p className="cc-helper">
                  Change the title and subtitle shown at the top of this admin modal.
                </p>
                <div className="cc-grid-2">
                  <label className="cc-underline-field">
                    <span>PANEL TITLE</span>
                    <input
                      type="text"
                      className="is-strong"
                      value={draft.commandCenter?.title ?? ""}
                      onChange={(e) => updateCommandLabel("title", e.target.value)}
                      maxLength="60"
                    />
                  </label>
                  <label className="cc-underline-field">
                    <span>PANEL SUBTITLE</span>
                    <input
                      type="text"
                      value={draft.commandCenter?.subtitle ?? ""}
                      onChange={(e) => updateCommandLabel("subtitle", e.target.value)}
                      maxLength="80"
                    />
                  </label>
                </div>
              </div>

              <div className="cc-info-callout">
                <p className="cc-callout-title">CATEGORY LOGIC</p>
                <p className="cc-helper">
                  System base categories appear first. Append custom categories below to display them sequentially in your Project Archive filter bar. Define rules using tags (e.g., <code>UI, UX</code> or <code>!UI, !UX</code>).
                </p>
              </div>

              <button
                type="button"
                className="cc-dashed-add"
                onClick={addCategory}
                disabled={categories.length >= 12}
              >
                + APPEND CATEGORY NODE
              </button>

              {categories.map((cat, index) => (
                <div className="cc-node-card cc-category-card" key={index}>
                  <div className="cc-node-actions">
                    <button
                      type="button"
                      className="cc-circle-btn is-muted"
                      onClick={() =>
                        setDraft((curr) => ({
                          ...curr,
                          categories: moveItem(curr.categories ?? [], index, index - 1),
                        }))
                      }
                      disabled={index === 0}
                      aria-label="Move category up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="cc-circle-btn is-muted"
                      onClick={() =>
                        setDraft((curr) => ({
                          ...curr,
                          categories: moveItem(curr.categories ?? [], index, index + 1),
                        }))
                      }
                      disabled={index === categories.length - 1}
                      aria-label="Move category down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="cc-circle-btn is-danger"
                      onClick={() => removeCategory(index)}
                      disabled={cat.system || categories.length <= 1}
                      title={cat.system ? "System filter cannot be removed" : "Remove category"}
                      aria-label="Remove category"
                    >
                      ×
                    </button>
                    {cat.system && <span className="cc-system-pill">SYSTEM FILTER</span>}
                  </div>
                  <div className="cc-grid-2 cc-underline-row">
                    <label className="cc-underline-field">
                      <span>CATEGORY NAME</span>
                      <input
                        type="text"
                        className="is-strong"
                        value={cat.name}
                        onChange={(e) => updateCategory(index, "name", e.target.value)}
                        maxLength="60"
                        required
                      />
                    </label>
                    <label className="cc-underline-field">
                      <span>FILTER TAGS (COMMA SEPARATED)</span>
                      <input
                        type="text"
                        className="is-mono-blue"
                        value={(cat.filterTags ?? []).join(", ")}
                        placeholder="e.g., UI, UX or !UI"
                        onChange={(e) =>
                          updateCategory(index, "filterTags", e.target.value.split(","))
                        }
                      />
                    </label>
                  </div>
                </div>
              ))}

              <p className="cc-helper">
                To add, edit (Curate), or delete projects inside each category, close Command Center and use the <strong>+ NEW ENTRY</strong>, <strong>CURATE</strong>, and delete buttons directly on the Archive section.
              </p>
            </div>
          )}

          {/* ===== TAB 6: CONTACT ===== */}
          {activeTab === "contact" && (
            <div className="cc-panel">
              <div className="cc-grid-2">
                <label className="cc-field">
                  <span>OFFICIAL EMAIL</span>
                  <input
                    type="email"
                    value={draft.contactEmail}
                    onChange={(e) =>
                      setDraft((curr) => ({ ...curr, contactEmail: e.target.value }))
                    }
                    maxLength="254"
                    required
                  />
                </label>
                <label className="cc-field">
                  <span>DIRECT PHONE</span>
                  <input
                    type="tel"
                    value={draft.contactPhone ?? ""}
                    onChange={(e) =>
                      setDraft((curr) => ({ ...curr, contactPhone: e.target.value }))
                    }
                    placeholder="+91 ..."
                    maxLength="40"
                  />
                </label>
              </div>

              <div className="cc-divider-heading">
                <span className="is-tracked">SOCIAL ECOSYSTEM</span>
                <button
                  type="button"
                  className="cc-emerald-pill-btn"
                  onClick={addSocial}
                  disabled={socials.length >= 16}
                >
                  + ADD CATEGORY
                </button>
              </div>

              {socials.map((item, index) => (
                <div className="cc-social-card" key={index}>
                  <label className="cc-field">
                    <span>CATEGORY NAME</span>
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => updateSocial(index, "name", e.target.value)}
                      maxLength="50"
                      required
                    />
                  </label>
                  <label className="cc-field">
                    <span>LINK / VALUE</span>
                    <input
                      type="text"
                      value={item.url}
                      onChange={(e) => updateSocial(index, "url", e.target.value)}
                      placeholder="https://..."
                      maxLength="500"
                    />
                  </label>
                  <button
                    type="button"
                    className="cc-circle-btn is-danger cc-social-remove"
                    onClick={() => removeSocial(index)}
                    aria-label="Remove social link"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* ===== CUSTOM TABS (created in PANELS — live sections on the portfolio!) ===== */}
          {activeCustomTabIndex >= 0 && (() => {
            const tab = customTabs[activeCustomTabIndex];
            const items = Array.isArray(tab.items) ? tab.items : [];
            return (
              <div className="cc-panel">
                <div className="cc-node-card">
                  <p className="cc-section-kicker">LIVE SECTION SETTINGS</p>
                  <p className="cc-helper">
                    This tab publishes directly as a real section on your live portfolio (with optional header navigation and automatic category filters).
                  </p>
                  <div className="cc-grid-2">
                    <label className="cc-field">
                      <span>TAB &amp; NAV LABEL</span>
                      <input
                        type="text"
                        value={tab.label}
                        onChange={(e) => updateCustomTab(activeCustomTabIndex, "label", e.target.value)}
                        placeholder="e.g., Certifications"
                        maxLength="32"
                        required
                      />
                    </label>
                    <label className="cc-field">
                      <span>SECTION HEADING</span>
                      <input
                        type="text"
                        value={tab.heading ?? ""}
                        onChange={(e) => updateCustomTab(activeCustomTabIndex, "heading", e.target.value)}
                        placeholder={tab.label || "Section Heading"}
                        maxLength="80"
                      />
                    </label>
                  </div>
                  <div className="cc-grid-3">
                    <label className="cc-field">
                      <span>EYEBROW KICKER</span>
                      <input
                        type="text"
                        value={tab.eyebrow ?? ""}
                        onChange={(e) => updateCustomTab(activeCustomTabIndex, "eyebrow", e.target.value)}
                        placeholder="e.g., CREDENTIALS"
                        maxLength="40"
                      />
                    </label>
                    <label className="cc-field">
                      <span>DISPLAY LAYOUT</span>
                      <select
                        value={tab.layout || "cards"}
                        onChange={(e) => updateCustomTab(activeCustomTabIndex, "layout", e.target.value)}
                      >
                        <option value="cards">Cards Grid</option>
                        <option value="timeline">Timeline Rows</option>
                        <option value="tags">Grouped Chips</option>
                      </select>
                    </label>
                    <label className="cc-checkbox-field">
                      <input
                        type="checkbox"
                        checked={tab.showInNav !== false}
                        onChange={(e) => updateCustomTab(activeCustomTabIndex, "showInNav", e.target.checked)}
                      />
                      <span>SHOW IN HEADER NAV</span>
                    </label>
                  </div>
                  <label className="cc-field">
                    <span>SECTION INTRO (OPTIONAL)</span>
                    <textarea
                      rows="2"
                      value={tab.description ?? ""}
                      onChange={(e) => updateCustomTab(activeCustomTabIndex, "description", e.target.value)}
                      placeholder="Short introduction shown beside this section heading..."
                      maxLength="400"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  className="cc-dashed-add"
                  onClick={() => addCustomTabItem(activeCustomTabIndex)}
                  disabled={items.length >= 24}
                >
                  + ADD {tab.label.toUpperCase()} ENTRY ({items.length} / 24)
                </button>

                {items.map((item, itemIdx) => (
                  <div className="cc-node-card" key={itemIdx}>
                    <div className="cc-node-actions">
                      <button
                        type="button"
                        className="cc-circle-btn is-muted"
                        onClick={() => moveCustomTabItem(activeCustomTabIndex, itemIdx, itemIdx - 1)}
                        disabled={itemIdx === 0}
                        aria-label="Move entry up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="cc-circle-btn is-muted"
                        onClick={() => moveCustomTabItem(activeCustomTabIndex, itemIdx, itemIdx + 1)}
                        disabled={itemIdx === items.length - 1}
                        aria-label="Move entry down"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="cc-circle-btn is-emerald"
                        onClick={() => duplicateCustomTabItem(activeCustomTabIndex, itemIdx)}
                        disabled={items.length >= 24}
                        aria-label="Duplicate entry"
                      >
                        ✦
                      </button>
                      <button
                        type="button"
                        className="cc-circle-btn is-danger"
                        onClick={() => removeCustomTabItem(activeCustomTabIndex, itemIdx)}
                        aria-label="Remove entry"
                      >
                        ×
                      </button>
                    </div>

                    <div className="cc-grid-2">
                      <label className="cc-field">
                        <span>TITLE</span>
                        <input
                          type="text"
                          value={item.title ?? ""}
                          onChange={(e) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "title", e.target.value)}
                          placeholder="e.g., AWS Cloud Practitioner"
                          maxLength="100"
                          required
                        />
                      </label>
                      <label className="cc-field">
                        <span>CATEGORY (CREATES FILTER PILLS)</span>
                        <input
                          type="text"
                          value={item.category ?? ""}
                          onChange={(e) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "category", e.target.value)}
                          placeholder="e.g., Cloud, Design, AI"
                          maxLength="50"
                        />
                      </label>
                    </div>

                    <div className="cc-grid-2">
                      <label className="cc-field">
                        <span>ISSUER / ORGANIZATION / SUBTITLE</span>
                        <input
                          type="text"
                          value={item.subtitle ?? ""}
                          onChange={(e) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "subtitle", e.target.value)}
                          placeholder="e.g., Amazon Web Services"
                          maxLength="100"
                        />
                      </label>
                      <label className="cc-field">
                        <span>DATE / PERIOD</span>
                        <input
                          type="text"
                          value={item.period ?? ""}
                          onChange={(e) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "period", e.target.value)}
                          placeholder="e.g., 2026"
                          maxLength="40"
                        />
                      </label>
                    </div>

                    <label className="cc-field">
                      <span>DESCRIPTION</span>
                      <textarea
                        rows="2"
                        value={item.description ?? ""}
                        onChange={(e) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "description", e.target.value)}
                        placeholder="Short details about this certification, award, or entry..."
                        maxLength="800"
                      />
                    </label>

                    <label className="cc-field">
                      <span>CREDENTIAL / EXTERNAL LINK URL (OPTIONAL)</span>
                      <input
                        type="text"
                        value={item.linkUrl ?? ""}
                        onChange={(e) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "linkUrl", e.target.value)}
                        placeholder="https://..."
                        maxLength="500"
                      />
                    </label>

                    <MediaUploadField
                      label="ATTACH FILE (CERTIFICATE PDF, IMAGE, VIDEO, OR MP3)"
                      kind="media"
                      value={item.imageUrl ?? ""}
                      mediaType={item.mediaType || "image"}
                      onChange={(url) => updateCustomTabItem(activeCustomTabIndex, itemIdx, "imageUrl", url)}
                      onMediaTypeChange={(mediaType) =>
                        updateCustomTabItem(activeCustomTabIndex, itemIdx, "mediaType", mediaType)
                      }
                      onUploadingChange={setMediaUploading}
                    />
                  </div>
                ))}

                <label className="cc-field">
                  <span>ADDITIONAL NOTES / TEXT (OPTIONAL)</span>
                  <textarea
                    rows="3"
                    value={tab.notes ?? ""}
                    onChange={(e) => updateCustomTab(activeCustomTabIndex, "notes", e.target.value)}
                    placeholder="Optional notes shown beneath this section on your portfolio..."
                    maxLength="2000"
                  />
                </label>
              </div>
            );
          })()}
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
            {mediaUploading ? "UPLOADING MEDIA..." : busy ? "APPLYING..." : "APPLY GLOBAL STATE"}
          </button>
        </div>
      </form>
    </div>
  );
}
