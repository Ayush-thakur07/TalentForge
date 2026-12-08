import { expect, test } from "@jest/globals";
import { filterProjects, getProjectSlots, paginateItems } from "./projectFilters";

const projects = [
  { id: "one", title: "React board", category: "Web", stack: ["React"], openRoles: [{ role: "UI" }] },
  { id: "two", title: "Python helper", category: "AI", stack: ["Python"], slotsOpen: 0 },
  { id: "three", title: "Another React app", category: "Web", stack: ["React"], openSlots: 2 }
];

test("filters projects using domain, tech, query, and recruiting state", () => {
  const result = filterProjects(projects, {
    query: "react",
    domain: "Web",
    tech: "React",
    recruitingOnly: true
  });

  expect(result.map((project) => project.id)).toEqual(["one", "three"]);
  expect(filterProjects(projects, { recruitingOnly: true }).map((project) => project.id)).toEqual(["one", "three"]);
});

test("uses a safe zero slot fallback and paginates without skipping items", () => {
  expect(getProjectSlots({})).toBe(0);
  expect(paginateItems(projects, 2, 2)).toEqual([projects[2]]);
});
