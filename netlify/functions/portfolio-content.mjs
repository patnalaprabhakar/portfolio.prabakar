import { getStore } from "../lib/tursoStore.mjs";
import { defaultPortfolioContent } from "../../src/portfolioContent.js";
import {
  getAuthConfig,
  getSession,
  isSameOrigin,
  jsonResponse,
} from "../lib/adminAuth.mjs";

const MAX_CONTENT_BYTES = 4 * 1024 * 1024;
const allowedVisuals = new Set(["assistant", "portfolio", "collaboration"]);
const allowedMediaTypes = new Set(["image", "video", "audio", "document"]);
const allowedCustomLayouts = new Set(["cards", "timeline", "tags"]);

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function cleanSafeUrl(value, { allowMailAndTel = false } = {}) {
  if (value === undefined || value === null || value === "") return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim().slice(0, 500);
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const allowed = allowMailAndTel
      ? ["https:", "http:", "mailto:", "tel:"]
      : ["https:", "http:"];
    return allowed.includes(parsed.protocol) ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function validateContent(input) {
  if (!input || typeof input !== "object") return null;

  const hero = {
    first: cleanText(input.hero?.first, 60),
    highlighted: cleanText(input.hero?.highlighted, 60),
    last: cleanText(input.hero?.last, 60),
    description: cleanText(input.hero?.description, 500),
  };

  const profileImageUrl = cleanSafeUrl(input.identity?.profileImageUrl);
  const cvUrl = cleanSafeUrl(input.cvUrl);
  if (profileImageUrl === null || cvUrl === null) return null;

  const identity = {
    fullName:
      cleanText(input.identity?.fullName, 80) ||
      defaultPortfolioContent.identity.fullName,
    tagline:
      cleanText(input.identity?.tagline, 80) ||
      defaultPortfolioContent.identity.tagline,
    title: cleanText(input.identity?.title, 120),
    description: cleanText(input.identity?.description, 1000),
    availabilityBadge:
      cleanText(input.identity?.availabilityBadge, 60) ||
      defaultPortfolioContent.identity.availabilityBadge,
    profileImageUrl,
    yearsNumber:
      cleanText(input.identity?.yearsNumber, 16) ||
      defaultPortfolioContent.identity.yearsNumber,
    yearsLabel:
      cleanText(input.identity?.yearsLabel, 40) ||
      defaultPortfolioContent.identity.yearsLabel,
  };

  const contactEmail = cleanText(input.contactEmail, 254);
  const contactPhone = cleanText(input.contactPhone, 40);
  if (
    Object.values(hero).some((value) => !value) ||
    !identity.title ||
    !identity.description ||
    !validEmail(contactEmail)
  ) {
    return null;
  }

  let socials = defaultPortfolioContent.socials;
  if (input.socials !== undefined) {
    if (!Array.isArray(input.socials) || input.socials.length > 16) return null;
    socials = [];
    for (const item of input.socials) {
      const name = cleanText(item?.name, 50);
      const url = cleanSafeUrl(item?.url, { allowMailAndTel: true });
      if (!name || url === null) return null;
      socials.push({ name, url });
    }
  }

  const commandCenter = {
    title:
      cleanText(input.commandCenter?.title, 60) ||
      defaultPortfolioContent.commandCenter.title,
    subtitle:
      cleanText(input.commandCenter?.subtitle, 80) ||
      defaultPortfolioContent.commandCenter.subtitle,
  };

  let customTabs = defaultPortfolioContent.customTabs;
  if (input.customTabs !== undefined) {
    if (!Array.isArray(input.customTabs) || input.customTabs.length > 6) return null;
    customTabs = [];
    for (const tab of input.customTabs) {
      const id = cleanText(tab?.id, 40).replace(/[^a-zA-Z0-9_-]/g, "");
      const label = cleanText(tab?.label, 32);
      const notes = cleanText(tab?.notes, 2000);
      if (!id || !label) return null;

      const eyebrow = cleanText(tab?.eyebrow, 40);
      const heading = cleanText(tab?.heading, 80);
      const description = cleanText(tab?.description, 400);
      const layout = allowedCustomLayouts.has(tab?.layout) ? tab.layout : "cards";
      const showInNav = tab?.showInNav !== false;

      const items = [];
      if (tab?.items !== undefined) {
        if (!Array.isArray(tab.items) || tab.items.length > 24) return null;
        for (const item of tab.items) {
          if (!item || typeof item !== "object") return null;
          const title = cleanText(item.title, 100);
          if (!title) return null;
          const imageUrl = cleanSafeUrl(item.imageUrl);
          const linkUrl = cleanSafeUrl(item.linkUrl);
          if (imageUrl === null || linkUrl === null) return null;
          const cleanItem = {
            title,
            category: cleanText(item.category, 50),
            subtitle: cleanText(item.subtitle, 100),
            period: cleanText(item.period, 40),
            description: cleanText(item.description, 800),
            imageUrl,
            mediaType: allowedMediaTypes.has(item.mediaType) ? item.mediaType : "image",
            linkUrl,
          };
          if (typeof item.fileName === "string" && item.fileName.trim()) {
            cleanItem.fileName = cleanText(item.fileName, 100);
          }
          items.push(cleanItem);
        }
      }

      customTabs.push({
        id,
        label,
        eyebrow,
        heading,
        description,
        layout,
        showInNav,
        notes,
        items,
      });
    }
  }

  let categories = defaultPortfolioContent.categories;
  if (input.categories !== undefined) {
    if (!Array.isArray(input.categories) || input.categories.length < 1 || input.categories.length > 12) {
      return null;
    }
    categories = [];
    for (const cat of input.categories) {
      const name = cleanText(cat?.name, 60);
      const rawTags = Array.isArray(cat?.filterTags) ? cat.filterTags : [];
      const filterTags = rawTags.slice(0, 12).map((t) => cleanText(t, 28)).filter(Boolean);
      if (!name) return null;
      categories.push({
        name,
        filterTags,
        system: Boolean(cat?.system),
      });
    }
  }

  if (!Array.isArray(input.projects)) {
    return null;
  }

  const projects = [];
  for (const project of input.projects) {
    if (!project || typeof project !== "object" || !Array.isArray(project.tags)) {
      return null;
    }
    const imageUrl = cleanSafeUrl(project.imageUrl);
    const linkUrl = cleanSafeUrl(project.linkUrl);
    if (imageUrl === null || linkUrl === null) return null;

    const cleanProject = {
      title: cleanText(project.title, 90),
      type: cleanText(project.type, 50),
      description: cleanText(project.description, 500),
      visual: allowedVisuals.has(project.visual) ? project.visual : "assistant",
      tags: project.tags.slice(0, 12).map((tag) => cleanText(tag, 28)).filter(Boolean),
    };
    if (project.category !== undefined) cleanProject.category = cleanText(project.category, 60);
    if (project.imageUrl !== undefined) cleanProject.imageUrl = imageUrl;
    if (project.mediaType !== undefined) {
      cleanProject.mediaType = allowedMediaTypes.has(project.mediaType) ? project.mediaType : "image";
    }
    if (project.linkUrl !== undefined) cleanProject.linkUrl = linkUrl;
    if (project.role !== undefined) cleanProject.role = cleanText(project.role, 80);
    if (project.timeline !== undefined) cleanProject.timeline = cleanText(project.timeline, 40);
    if (project.executionDetails !== undefined) {
      cleanProject.executionDetails = cleanText(project.executionDetails, 800);
    }
    if (project.gallery !== undefined) {
      if (!Array.isArray(project.gallery) || project.gallery.length > 12) {
        return null;
      }
      const gallery = [];
      for (const item of project.gallery) {
        const rawUrl = typeof item === "string" ? item : item?.url;
        const safeUrl = cleanSafeUrl(rawUrl);
        if (safeUrl === null) return null;
        if (!safeUrl) continue;
        const mediaType =
          typeof item === "object" && allowedMediaTypes.has(item?.mediaType)
            ? item.mediaType
            : "image";
        const entry = { url: safeUrl, mediaType };
        if (typeof item === "object" && typeof item?.fileName === "string" && item.fileName.trim()) {
          entry.fileName = cleanText(item.fileName, 100);
        }
        gallery.push(entry);
      }
      cleanProject.gallery = gallery;
    }
    if (
      !cleanProject.title ||
      !cleanProject.type ||
      !cleanProject.description ||
      cleanProject.tags.length === 0
    ) {
      return null;
    }
    projects.push(cleanProject);
  }

  let journey = defaultPortfolioContent.journey;
  if (input.journey !== undefined) {
    if (!Array.isArray(input.journey) || input.journey.length < 1 || input.journey.length > 12) {
      return null;
    }
    journey = [];
    for (const [index, item] of input.journey.entries()) {
      const achievementsSource = Array.isArray(item?.achievements)
        ? item.achievements
        : typeof item?.description === "string"
          ? item.description.split("\n")
          : [];
      const achievements = achievementsSource
        .slice(0, 16)
        .map((line) => cleanText(line, 400))
        .filter(Boolean);

      const company = cleanText(item?.company, 80);
      const role = cleanText(item?.role, 80);
      const period = cleanText(item?.period, 40);
      const phase =
        cleanText(item?.phase, 50) ||
        period ||
        `${String(index + 1).padStart(2, "0")} / EXPERIENCE`;
      const title =
        cleanText(item?.title, 90) ||
        (role && company ? `${role} at ${company}` : role || company);
      const description =
        cleanText(item?.description, 2000) || achievements.join("\n");

      if ((!title && !company && !role) || !description) {
        return null;
      }

      journey.push({
        company,
        role,
        period,
        phase,
        title,
        description,
        achievements: achievements.length > 0 ? achievements : [description],
      });
    }
  }

  let expertise = defaultPortfolioContent.expertise;
  if (input.expertise !== undefined) {
    if (!Array.isArray(input.expertise) || input.expertise.length < 1 || input.expertise.length > 12) {
      return null;
    }
    expertise = [];
    for (const group of input.expertise) {
      if (!group || typeof group !== "object" || !Array.isArray(group.skills)) {
        return null;
      }
      const cleanGroup = {
        title: cleanText(group.title, 60),
        skills: group.skills.slice(0, 20).map((skill) => cleanText(skill, 40)).filter(Boolean),
      };
      if (!cleanGroup.title || cleanGroup.skills.length === 0) {
        return null;
      }
      expertise.push(cleanGroup);
    }
  }

  return {
    hero,
    identity,
    contactEmail,
    contactPhone,
    cvUrl,
    socials,
    commandCenter,
    customTabs,
    categories,
    journey,
    expertise,
    projects,
  };
}

function mergeWithDefaults(saved) {
  if (!saved || typeof saved !== "object") return defaultPortfolioContent;
  return {
    ...defaultPortfolioContent,
    ...saved,
    hero: { ...defaultPortfolioContent.hero, ...(saved.hero ?? {}) },
    identity: { ...defaultPortfolioContent.identity, ...(saved.identity ?? {}) },
    contactPhone: typeof saved.contactPhone === "string" ? saved.contactPhone : "",
    cvUrl: typeof saved.cvUrl === "string" ? saved.cvUrl : "",
    socials: Array.isArray(saved.socials) ? saved.socials : defaultPortfolioContent.socials,
    commandCenter: {
      ...defaultPortfolioContent.commandCenter,
      ...(saved.commandCenter ?? {}),
    },
    customTabs: Array.isArray(saved.customTabs)
      ? saved.customTabs
      : defaultPortfolioContent.customTabs,
    categories:
      Array.isArray(saved.categories) && saved.categories.length > 0
        ? saved.categories
        : defaultPortfolioContent.categories,
    journey:
      Array.isArray(saved.journey) && saved.journey.length > 0
        ? saved.journey
        : defaultPortfolioContent.journey,
    expertise:
      Array.isArray(saved.expertise) && saved.expertise.length > 0
        ? saved.expertise
        : defaultPortfolioContent.expertise,
    projects: Array.isArray(saved.projects)
      ? saved.projects
      : defaultPortfolioContent.projects,
  };
}

function storageUnavailable(error) {
  console.error("Portfolio storage request failed:", error);
  const message =
    error instanceof Error &&
    (error.message.includes("Turso storage is not configured") ||
      error.message.includes("Turso storage requires TURSO_AUTH_TOKEN"))
    ? "Portfolio storage is not configured. Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN."
    : "Portfolio storage is unavailable.";
  return jsonResponse(503, { error: message });
}

export function createPortfolioContentHandler({ getStore: getStoreProvider = getStore } = {}) {
  return async (event) => {
    if (event.httpMethod === "GET") {
      try {
        const store = getStoreProvider("portfolio-content");
        const content = await store.get("published-content", { type: "json" });
        const merged = mergeWithDefaults(content);
        return jsonResponse(200, merged);
      } catch (error) {
        return storageUnavailable(error);
      }
    }

    if (event.httpMethod !== "PUT") {
      return jsonResponse(405, { error: "Method not allowed." }, { allow: "GET, PUT" });
    }
    if (!isSameOrigin(event)) {
      return jsonResponse(403, { error: "Request origin is not allowed." });
    }

    const config = getAuthConfig();
    if (!config || !getSession(event, config.sessionSecret)) {
      return jsonResponse(401, { error: "Sign in to update portfolio content." });
    }
    if (!event.body || Buffer.byteLength(event.body, "utf8") > MAX_CONTENT_BYTES) {
      return jsonResponse(400, { error: "Portfolio content is empty or exceeds the 4 MB limit." });
    }

    let input;
    try {
      input = JSON.parse(event.body);
    } catch {
      return jsonResponse(400, { error: "Portfolio content must be valid JSON." });
    }

    const content = validateContent(input);
    if (!content) {
      return jsonResponse(400, { error: "Portfolio content is incomplete or invalid." });
    }

    try {
      const store = getStoreProvider("portfolio-content");
      await store.setJSON("published-content", content);

      return jsonResponse(200, {
        saved: true,
        content,
      });
    } catch (error) {
      return storageUnavailable(error);
    }
  };
}

export const handler = createPortfolioContentHandler();
