import { useEffect, useMemo, useState } from "react";
import { projectsData, getProjectLead } from "../data/projects";
import PostModal from "../assets/Components/Dashboard/Hero/PostModal";
import ProjectCard from "../components/projects/ProjectCard";
import ProjectDetailDrawer from "../components/projects/ProjectDetailDrawer";
import useDebouncedValue from "../hooks/useDebouncedValue";
import { filterProjects, getProjectSlots, paginateItems } from "../utils/projectFilters";
import "./BrowseOpenProjects.css";

export default function BrowseOpenProjects() {
  const [searchQuery, setSearchQuery] = useState("");
  const debouncedSearchQuery = useDebouncedValue(searchQuery);
  const [selectedDomain, setSelectedDomain] = useState("All Domains");
  const [recruitingOnly, setRecruitingOnly] = useState(true);
  const [viewMode, setViewMode] = useState("grid");
  const [page, setPage] = useState(1);
  const [activeProject, setActiveProject] = useState(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [activeTech, setActiveTech] = useState("");
  const [sentProjectIds, setSentProjectIds] = useState({});
  const [toast, setToast] = useState("");

  const domains = useMemo(
    () => [...new Set(projectsData.map((project) => project.category).filter(Boolean))],
    []
  );

  const filteredProjects = useMemo(() => {
    return filterProjects(projectsData, {
      query: debouncedSearchQuery,
      domain: selectedDomain,
      recruitingOnly,
      tech: activeTech
    });
  // Recompute once when all filters change so card, counter, and spotlight stay synchronized.
  }, [debouncedSearchQuery, selectedDomain, recruitingOnly, activeTech]);

  const pageSize = 6;
  const pageCount = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const visibleProjects = useMemo(
    () => paginateItems(filteredProjects, page, pageSize),
    [filteredProjects, page]
  );

  // Keep the toast visible briefly, then clean up its timer when it changes or unmounts.
  useEffect(() => {
    if (!toast) return undefined;
    const timerId = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timerId);
  }, [toast]);

  const changeTechFilter = (tech) => {
    setActiveTech(tech);
    setPage(1);
  };

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedDomain("All Domains");
    setRecruitingOnly(false);
    setActiveTech("");
    setPage(1);
  };

  const sendJoinRequest = (project) => {
    if (sentProjectIds[project.id]) return;

    setSentProjectIds((current) => ({ ...current, [project.id]: true }));
    setToast(`Request sent to ${getProjectLead(project.leadId)?.name || "the project lead"}`);
  };

  const isDefaultGridView =
    viewMode === "grid" &&
    !debouncedSearchQuery.trim() &&
    selectedDomain === "All Domains" &&
    recruitingOnly &&
    !activeTech &&
    page === 1;

  const spotlightProject = isDefaultGridView ? visibleProjects[0] : null;
  const remainingProjects = spotlightProject
    ? visibleProjects.filter((project) => project.id !== spotlightProject.id)
    : visibleProjects;

  return (
    <div className="bop-page">
      <header className="bop-header">
        <div className="bop-status-pill"><span /> CAMPUS COLLABORATION FEED</div>
        <h1><span>Browse Open</span> <strong>Projects</strong></h1>
        <p>Discover active student-led projects with open collaborator slots.</p>
      </header>

      <div className="bop-toolbar">
        <label className="bop-search">
          <i className="bi bi-search" aria-hidden="true" />
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search by project title or domain..."
            aria-label="Search projects"
          />
        </label>

        <label className="bop-domain">
          <span>Domain</span>
          <select value={selectedDomain} onChange={(event) => {
            setSelectedDomain(event.target.value);
            setPage(1);
          }}>
            <option>All Domains</option>
            {domains.map((domain) => <option key={domain} value={domain}>{domain}</option>)}
          </select>
        </label>

        <button
          type="button"
          className={`bop-recruiting ${recruitingOnly ? "active" : ""}`}
          onClick={() => {
            setRecruitingOnly((active) => !active);
            setPage(1);
          }}
          aria-pressed={recruitingOnly}
        >
          <span className="bop-toggle"><span /></span>
          <span>Recruiting Only (Slots &gt; 0)</span>
        </button>

        <button type="button" className="bop-post-btn" onClick={() => setPostModalOpen(true)}>
          <i className="bi bi-plus-lg" aria-hidden="true" />
          Post a Project
        </button>
      </div>

      {(activeTech || searchQuery || selectedDomain !== "All Domains") && (
        <div className="bop-active-filters">
          {activeTech && (
            <button type="button" onClick={() => changeTechFilter("")}>
              Tech: {activeTech} <span>×</span>
            </button>
          )}
        </div>
      )}

      <div className="bop-results-bar">
        <div className="bop-count-pill" key={filteredProjects.length}>
          <span className="bop-count-live" />
          {filteredProjects.length} open {filteredProjects.length === 1 ? "project" : "projects"} found
        </div>
        <div className="bop-view-toggle" aria-label="Project view">
          <button
            type="button"
            className={viewMode === "grid" ? "active" : ""}
            onClick={() => setViewMode("grid")}
            aria-label="Grid view"
            aria-pressed={viewMode === "grid"}
          >
            <i className="bi bi-grid" />
          </button>
          <button
            type="button"
            className={viewMode === "list" ? "active" : ""}
            onClick={() => setViewMode("list")}
            aria-label="List view"
            aria-pressed={viewMode === "list"}
          >
            <i className="bi bi-list-ul" />
          </button>
        </div>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="bop-empty">
          <i className="bi bi-folder2-open" />
          <h2>No projects found</h2>
          <p>Try changing your search or filters.</p>
          <button type="button" className="bop-btn-primary" onClick={resetFilters}>Reset Filters</button>
        </div>
      ) : (
        <>
          <div className={`bop-project-grid ${viewMode === "list" ? "bop-project-list" : ""}`}>
            {spotlightProject && (
              <ProjectCard
                key={spotlightProject.id}
                project={spotlightProject}
                lead={getProjectLead(spotlightProject.leadId)}
                slots={getProjectSlots(spotlightProject)}
                featured
                joinSent={Boolean(sentProjectIds[spotlightProject.id])}
                onOpen={setActiveProject}
                onJoin={sendJoinRequest}
                onTechFilter={changeTechFilter}
              />
            )}
            {remainingProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                lead={getProjectLead(project.leadId)}
                slots={getProjectSlots(project)}
                joinSent={Boolean(sentProjectIds[project.id])}
                onOpen={setActiveProject}
                onJoin={sendJoinRequest}
                onTechFilter={changeTechFilter}
              />
            ))}
          </div>
          {pageCount > 1 && (
            <nav className="bop-pagination" aria-label="Project result pages">
              <button type="button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}>
                Previous
              </button>
              <span>Page {page} of {pageCount}</span>
              <button type="button" onClick={() => setPage((current) => Math.min(pageCount, current + 1))} disabled={page === pageCount}>
                Next
              </button>
            </nav>
          )}
        </>
      )}

      {activeProject && (
        <ProjectDetailDrawer
          project={activeProject}
          lead={getProjectLead(activeProject.leadId)}
          slots={getProjectSlots(activeProject)}
          joinSent={Boolean(sentProjectIds[activeProject.id])}
          onClose={() => setActiveProject(null)}
          onJoin={sendJoinRequest}
        />
      )}

      {postModalOpen && <PostModal onClose={() => setPostModalOpen(false)} />}

      {toast && (
        <div className="bop-toast" role="status">
          <i className="bi bi-check-circle-fill" />
          {toast}
        </div>
      )}
    </div>
  );
}
