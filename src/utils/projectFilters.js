import { getProjectLead } from "../data/projects";

export function getProjectSlots(project) {
  if (Number.isInteger(project.slotsOpen)) return Math.max(0, project.slotsOpen);
  if (Number.isInteger(project.openSlots)) return Math.max(0, project.openSlots);
  return Array.isArray(project.openRoles) ? project.openRoles.length : 0;
}

export function filterProjects(projects, { query = "", domain = "All Domains", recruitingOnly = false, tech = "" } = {}) {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedTech = tech.toLowerCase();

  return projects.filter((project) => {
    if (domain !== "All Domains" && project.category !== domain) return false;
    if (recruitingOnly && getProjectSlots(project) === 0) return false;

    const stack = Array.isArray(project.stack) ? project.stack : [];
    if (normalizedTech && !stack.some((item) => item.toLowerCase() === normalizedTech)) return false;
    if (!normalizedQuery) return true;

    const lead = getProjectLead(project.leadId);
    const searchable = [
      project.title,
      project.category,
      lead?.name,
      ...stack
    ].filter(Boolean).join(" ").toLowerCase();

    return searchable.includes(normalizedQuery);
  });
}

export function paginateItems(items, page, pageSize) {
  const start = (page - 1) * pageSize;
  return items.slice(start, start + pageSize);
}
