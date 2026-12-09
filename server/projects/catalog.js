import { getProjectBySlugOrId, projectsData } from "../../src/data/projects.js";

function toPublicProject(project) {
  return {
    id: project.id,
    slug: project.slug,
    title: project.title,
    tagline: project.tagline,
    description: project.description,
    category: project.category,
    featured: Boolean(project.featured),
    status: project.status,
    stage: project.stage,
    leadId: project.leadId,
    contributorIds: project.contributorIds || [],
    stack: project.stack || [],
    collaborationNeeds: project.collaborationNeeds || "",
    openRoles: project.openRoles || [],
    highlights: project.highlights || [],
    slotsOpen: Number.isInteger(project.slotsOpen)
      ? project.slotsOpen
      : (project.openRoles || []).length,
  };
}

export function listPublicProjects() {
  return projectsData.map(toPublicProject);
}

export function findPublicProject(identifier) {
  const project = getProjectBySlugOrId(identifier);
  return project ? toPublicProject(project) : null;
}
