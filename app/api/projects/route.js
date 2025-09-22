import { created, json, withErrorHandling } from "@/lib/api/http.js";
import { badRequest, conflict } from "@/lib/api/errors.js";
import { readJson } from "@/lib/api/body.js";
import { requireSession } from "@/lib/auth/session.js";
import { r, runQuery } from "@/lib/rethinkdb";

const VISIBILITY_VALUES = new Set(["private", "team"]);

function normalizeVisibility(value) {
  if (!value) {
    return "private";
  }

  const normalized = value.toLowerCase();
  if (!VISIBILITY_VALUES.has(normalized)) {
    throw badRequest("Invalid visibility value");
  }

  return normalized;
}

export const GET = withErrorHandling(async () => {
  const session = await requireSession();

  const memberships = await runQuery(
    r
      .table("project_members")
      .getAll(session.user.id, { index: "user_id" })
      .coerceTo("array")
  );

  if (memberships.length === 0) {
    return json({ projects: [] });
  }

  const projectIds = [...new Set(memberships.map((membership) => membership.project_id))];

  const projects = await runQuery(
    r
      .table("projects")
      .getAll(r.args(projectIds))
      .coerceTo("array")
  );

  const projectMap = new Map(projects.map((project) => [project.id, project]));

  const enriched = memberships
    .map((membership) => {
      const project = projectMap.get(membership.project_id);
      if (!project) {
        return null;
      }

      return {
        ...project,
        membership: {
          role: membership.role,
          invited_by: membership.invited_by,
          created_at: membership.created_at,
        },
      };
    })
    .filter(Boolean);

  return json({ projects: enriched });
});

export const POST = withErrorHandling(async (request) => {
  const session = await requireSession();
  const payload = await readJson(request);

  const name = payload?.name?.trim();
  const key = payload?.key?.trim();
  const visibility = normalizeVisibility(payload?.visibility ?? "private");

  if (!name) {
    throw badRequest("Project name is required");
  }

  if (key) {
    const existing = await runQuery(
      r
        .table("projects")
        .filter((row) => row("key").default("").downcase().eq(key.toLowerCase()))
        .count()
    );

    if (existing > 0) {
      throw conflict("Project key already exists");
    }
  }

  const now = new Date().toISOString();

  const projectInsert = await runQuery(
    r
      .table("projects")
      .insert(
        {
          name,
          key: key ?? null,
          visibility,
          owner_id: session.user.id,
          created_at: now,
          updated_at: now,
        },
        { returnChanges: true }
      )
  );

  const project = projectInsert?.changes?.[0]?.new_val;
  if (!project) {
    throw new Error("Failed to insert project");
  }

  await runQuery(
    r.table("project_members").insert({
      project_id: project.id,
      user_id: session.user.id,
      role: "owner",
      invited_by: session.user.id,
      created_at: now,
    })
  );

  return created({ project: { ...project, membership: { role: "owner" } } });
});
