import { getRethinkConnection, r } from "./client.js";

export async function openTableChangefeed(tableName, options = {}) {
  const { selector, includeInitial = false, squash = false, fields } = options;
  const connection = await getRethinkConnection();

  let query = r.table(tableName);
  if (typeof selector === "function") {
    query = selector(query);
  }

  const changeOptions = {
    includeInitial,
    squash,
  };

  if (Array.isArray(fields) && fields.length > 0) {
    changeOptions.fields = fields;
  }

  return query.changes(changeOptions).run(connection);
}

export async function iterateChangefeed(cursor, handler) {
  await cursor.eachAsync(async (change) => {
    await handler(change);
  });
}

export async function closeChangefeed(cursor) {
  if (!cursor) {
    return;
  }

  try {
    await cursor.close();
  } catch (error) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("Failed to close RethinkDB changefeed", error);
    }
  }
}
