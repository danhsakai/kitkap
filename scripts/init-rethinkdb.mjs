#!/usr/bin/env node
import process from "node:process";
import rethinkdb from "rethinkdb";
import { getRethinkConfig, describeRethinkConfig } from "../lib/rethinkdb/config.js";
import { schema, tableNames } from "../lib/rethinkdb/schema.js";

async function ensureDatabase(connection, dbName) {
  const databases = await rethinkdb.dbList().run(connection);
  if (!databases.includes(dbName)) {
    await rethinkdb.dbCreate(dbName).run(connection);
    console.log(`Created database ${dbName}`);
  } else {
    console.log(`Database ${dbName} already exists`);
  }
}

async function ensureTable(connection, dbName, tableName, definition) {
  const existingTables = await rethinkdb.db(dbName).tableList().run(connection);
  if (!existingTables.includes(tableName)) {
    await rethinkdb.db(dbName).tableCreate(tableName).run(connection);
    console.log(`Created table ${tableName}`);
  }

  const indexList = await rethinkdb.db(dbName).table(tableName).indexList().run(connection);
  const missingIndexes = [];

  for (const index of definition.indexes ?? []) {
    if (indexList.includes(index.name)) {
      continue;
    }

    const indexBuilder = rethinkdb.db(dbName).table(tableName);
    if (typeof index.compute === "function") {
      if (index.options) {
        await indexBuilder
          .indexCreate(index.name, index.compute, index.options)
          .run(connection);
      } else {
        await indexBuilder.indexCreate(index.name, index.compute).run(connection);
      }
    } else if (index.options) {
      await indexBuilder.indexCreate(index.name, null, index.options).run(connection);
    } else {
      await indexBuilder.indexCreate(index.name).run(connection);
    }

    missingIndexes.push(index.name);
  }

  if (missingIndexes.length > 0) {
    await rethinkdb.db(dbName).table(tableName).indexWait(...missingIndexes).run(connection);
    console.log(`Ensured indexes on ${tableName}: ${missingIndexes.join(", ")}`);
  }
}

async function main() {
  const config = getRethinkConfig();
  const targetDb = config.db;
  const connectionConfig = { ...config };
  delete connectionConfig.db;

  console.log(`Connecting to ${describeRethinkConfig()}...`);
  const connection = await rethinkdb.connect(connectionConfig);

  try {
    await ensureDatabase(connection, targetDb);

    for (const table of tableNames) {
      const definition = schema[table];
      await ensureTable(connection, targetDb, table, definition);
    }

    console.log("Schema synchronization complete");
  } finally {
    await connection.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
