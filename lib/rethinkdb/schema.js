const simple = (name, options = undefined) => ({ name, options });
const compound = (name, fields, options = undefined) => ({
  name,
  compute: (row) => fields.map((field) => row(field)),
  options,
});
const computed = (name, compute, options = undefined) => ({ name, compute, options });

export const schema = {
  users: {
    description: "user accounts",
    indexes: [simple("email")],
  },
  projects: {
    description: "projects/workspaces",
    indexes: [simple("owner_id")],
  },
  project_members: {
    description: "membership records",
    indexes: [
      simple("project_id"),
      simple("user_id"),
      compound("project_user", ["project_id", "user_id"]),
    ],
  },
  columns: {
    description: "kanban columns",
    changefeed: true,
    indexes: [
      simple("project_id"),
      compound("project_sort", ["project_id", "sort"]),
    ],
  },
  cards: {
    description: "task cards",
    changefeed: true,
    indexes: [
      simple("project_id"),
      simple("column_id"),
      simple("sort"),
      simple("status"),
      simple("priority"),
      simple("due_at"),
      simple("created_by"),
      compound("project_column_sort", ["project_id", "column_id", "sort"]),
      compound("project_due", ["project_id", "due_at"]),
    ],
  },
  card_assignees: {
    description: "card assignees",
    changefeed: true,
    indexes: [
      simple("card_id"),
      simple("user_id"),
      compound("card_user", ["card_id", "user_id"]),
    ],
  },
  card_subtasks: {
    description: "card subtasks",
    changefeed: true,
    indexes: [simple("card_id"), compound("card_sort", ["card_id", "sort"])],
  },
  card_tags: {
    description: "project tag dictionary",
    changefeed: true,
    indexes: [
      simple("project_id"),
      computed(
        "project_name_ci",
        (row) => [row("project_id"), row("name").downcase()]
      ),
    ],
  },
  card_tag_map: {
    description: "tag assignments",
    changefeed: true,
    indexes: [simple("card_id"), simple("tag_id")],
  },
  attachments: {
    description: "card attachments metadata",
    indexes: [simple("card_id"), simple("created_by")],
  },
  comments: {
    description: "card comments",
    changefeed: true,
    indexes: [simple("card_id"), simple("parent_id")],
  },
  activities: {
    description: "activity log",
    indexes: [simple("project_id"), simple("actor_id")],
  },
  notifications: {
    description: "in-app notifications",
    indexes: [
      simple("user_id"),
      simple("project_id"),
      simple("read"),
      compound("user_project", ["user_id", "project_id"]),
    ],
  },
};

export const dynamicTables = Object.freeze(
  Object.entries(schema)
    .filter(([, definition]) => definition.changefeed)
    .map(([name]) => name)
);

export const tableNames = Object.freeze(Object.keys(schema));

export function getTableDefinition(tableName) {
  return schema[tableName];
}
