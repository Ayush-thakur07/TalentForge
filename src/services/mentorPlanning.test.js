import { describe, expect, test } from "@jest/globals";
import {
  computeSkillProgressions,
  computeTopSkillGaps,
  createDemoSessionData,
  createSessionLinkRecord,
  createUniqueSessionSlug,
  isSessionSlugUnique,
  loadMentorPlanningData,
  mentorPlanningStorageKey,
  sanitizeSessionSlug,
  saveMentorPlanningData,
} from "./mentorPlanning";

describe("mentor planning helpers", () => {
  test("sanitizes slugs and generates a unique suffix without conflicting with the edited record", () => {
    expect(sanitizeSessionSlug("  15 Min — Café & Chat!!  ")).toBe("15-min-cafe-chat");
    const links = [{ id: "one", slug: "project-review" }, { id: "two", slug: "project-review-2" }];

    expect(createUniqueSessionSlug("Project Review", links)).toBe("project-review-3");
    expect(isSessionSlugUnique("project-review", links, "one")).toBe(true);
    expect(isSessionSlugUnique("project-review", links)).toBe(false);
  });

  test("creates normalized session records and stores links separately for each mentor", () => {
    const link = createSessionLinkRecord({
      title: " 15 min Unblock Chat ",
      durationMinutes: 15,
      mode: "ONLINE",
      locationOrUrl: "Meet link shared on booking",
      visibility: "DISCOVER",
      enabled: true,
      mentorSlug: "Taylor Faculty",
      slug: "15min",
    });
    const data = { links: [link], upcoming: [] };
    const storage = {
      values: new Map(),
      getItem(key) { return this.values.get(key) || null; },
      setItem(key, value) { this.values.set(key, value); },
    };

    saveMentorPlanningData("mentor-a", data, storage);
    expect(mentorPlanningStorageKey("mentor-a")).not.toBe(mentorPlanningStorageKey("mentor-b"));
    expect(loadMentorPlanningData("mentor-a", storage)).toEqual(data);
    expect(loadMentorPlanningData("mentor-b", storage)).toEqual({ links: [], upcoming: [] });
    expect(link).toEqual(expect.objectContaining({
      id: "taylor-faculty-15min",
      title: "15 min Unblock Chat",
      mentorSlug: "taylor-faculty",
      slug: "15min",
      source: "local",
    }));
  });

  test("computes progression transitions and latest levels when no prior level exists", () => {
    const progressions = computeSkillProgressions([
      {
        id: "claim-a",
        studentName: "Aarav Sharma",
        skillName: "MySQL",
        projectTitle: "Queue Engine",
        status: "VERIFIED",
        proficiency: "ADVANCED",
        history: [
          { proficiency: "BEGINNER", evaluatedAt: "2026-01-01T10:00:00.000Z" },
          { proficiency: "INTERMEDIATE", evaluatedAt: "2026-02-01T10:00:00.000Z" },
        ],
      },
      {
        id: "claim-b",
        studentName: "Mira Kapoor",
        skillName: "React",
        projectTitle: "Queue Engine",
        status: "VERIFIED",
        proficiency: "BEGINNER",
        proficiencyRated: true,
        history: [],
      },
      {
        id: "claim-c",
        studentName: "Unrated Student",
        skillName: "CSS",
        proficiency: "INTERMEDIATE",
        proficiencyRated: false,
        history: [],
      },
    ]);

    expect(progressions).toHaveLength(2);
    expect(progressions).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: "claim-a",
        previousLevel: "INTERMEDIATE",
        currentLevel: "ADVANCED",
      }),
      expect.objectContaining({
        id: "claim-b",
        previousLevel: "—",
        currentLevel: "BEGINNER",
      }),
    ]));
  });

  test("aggregates gap tasks and change/rejection skills, sorted and capped at five", () => {
    const gaps = computeTopSkillGaps([
      { skillName: "REST APIs", status: "CHANGES_REQUESTED", gapTask: { label: "Add unit tests" } },
      { skillName: "REST APIs", status: "REJECTED", gapTask: { label: "Add unit tests" } },
      { skillName: "MySQL", status: "PENDING", gapTask: { label: "Improve error handling" } },
      { skillName: "React", status: "CHANGES_REQUESTED" },
      { skillName: "CSS", status: "REJECTED" },
      { skillName: "Node", status: "REJECTED" },
      { skillName: "Git", status: "CHANGES_REQUESTED" },
    ]);

    expect(gaps).toHaveLength(5);
    expect(gaps.slice(0, 3)).toEqual([
      { label: "Add unit tests", count: 2 },
      { label: "REST APIs", count: 2 },
      { label: "CSS", count: 1 },
    ]);
  });

  test("creates the requested local demo links and upcoming slot", () => {
    const demo = createDemoSessionData("Taylor Faculty", new Date("2026-12-18T08:00:00.000Z"));
    const startsAt = new Date(demo.upcoming[0].startsAt);

    expect(demo.links.map((link) => [link.title, link.slug, link.visibility, link.enabled, link.mode])).toEqual([
      ["15 min Unblock Chat", "15min", "DISCOVER", true, "ONLINE"],
      ["30 min Project Review", "30min", "HIDDEN", true, "IN_PERSON"],
    ]);
    expect(demo.upcoming[0]).toEqual(expect.objectContaining({
      title: "Team 04 Demo",
      location: "Lab 3",
      status: "SCHEDULED",
      source: "demo",
    }));
    expect(startsAt.getHours()).toBe(16);
    expect(startsAt.getMinutes()).toBe(15);
  });
});
