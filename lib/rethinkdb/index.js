export { getRethinkConnection, getConnectionState, runQuery, r } from "./client.js";
export { describeRethinkConfig, getRethinkConfig } from "./config.js";
export { closeChangefeed, iterateChangefeed, openTableChangefeed } from "./changefeeds.js";
