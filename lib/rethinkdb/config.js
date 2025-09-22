import fs from "node:fs";

const DEFAULT_PORT = 28015;

const disabledValues = new Set(["", "0", "false", "disable", "disabled", "no"]);

export function getRethinkConfig() {
  const {
    RETHINKDB_HOST = "localhost",
    RETHINKDB_PORT = `${DEFAULT_PORT}`,
    RETHINKDB_DB = "kitkap",
    RETHINKDB_USERNAME = "admin",
    RETHINKDB_PASSWORD = "",
    RETHINKDB_TLS = "disable",
    RETHINKDB_TIMEOUT = "5000",
    RETHINKDB_CERT_PATH = "",
  } = process.env;

  const config = {
    host: RETHINKDB_HOST,
    port: Number.parseInt(RETHINKDB_PORT, 10) || DEFAULT_PORT,
    db: RETHINKDB_DB,
    user: RETHINKDB_USERNAME,
    password: RETHINKDB_PASSWORD,
    timeout: Number.parseInt(RETHINKDB_TIMEOUT, 10) || 5000,
  };

  if (!disabledValues.has(RETHINKDB_TLS.toLowerCase())) {
    config.ssl = {};
    if (RETHINKDB_CERT_PATH) {
      config.ssl.ca = fs.readFileSync(RETHINKDB_CERT_PATH);
    } else {
      config.ssl.rejectUnauthorized = false;
    }
  }

  return config;
}

export function describeRethinkConfig() {
  const { host, port, db } = getRethinkConfig();
  return `${host}:${port}/${db}`;
}
