import rethinkdb from "rethinkdb";
import { describeRethinkConfig, getRethinkConfig } from "./config.js";

const globalState = globalThis;

if (!globalState.__rethinkdb_state) {
  globalState.__rethinkdb_state = {
    connection: null,
    promise: null,
  };
}

const state = globalState.__rethinkdb_state;

async function createConnection() {
  const config = getRethinkConfig();
  const connection = await rethinkdb.connect(config);

  connection.on("close", () => {
    state.connection = null;
    state.promise = null;
  });

  return connection;
}

export async function getRethinkConnection() {
  if (state.connection && state.connection.open) {
    return state.connection;
  }

  if (!state.promise) {
    state.promise = createConnection()
      .then((connection) => {
        state.connection = connection;
        return connection;
      })
      .catch((error) => {
        state.promise = null;
        throw error;
      });
  }

  const connection = await state.promise;

  if (!connection.open) {
    state.connection = null;
    state.promise = null;
    return getRethinkConnection();
  }

  return connection;
}

export async function runQuery(query) {
  const connection = await getRethinkConnection();
  return query.run(connection);
}

export function getConnectionState() {
  return {
    connected: Boolean(state.connection?.open),
    target: describeRethinkConfig(),
  };
}

export { rethinkdb as r };
