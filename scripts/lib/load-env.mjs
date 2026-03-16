import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function parseEnvFile(filePath) {
  const file = readFileSync(filePath, "utf8");
  const entries = {};

  for (const rawLine of file.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith("#")) {
      continue;
    }

    const separatorIndex = line.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    entries[key] = value;
  }

  return entries;
}

export function readLocalEnvFiles() {
  const envFiles = [".env", ".env.local"];
  const entries = {};
  const loadedFiles = [];

  for (const relativePath of envFiles) {
    const fullPath = resolve(process.cwd(), relativePath);

    if (existsSync(fullPath)) {
      const fileEntries = parseEnvFile(fullPath);

      Object.assign(entries, fileEntries);
      loadedFiles.push({
        path: fullPath,
        keys: Object.keys(fileEntries)
      });
    }
  }

  return {
    entries,
    loadedFiles
  };
}

export function readEnvFile(relativePath) {
  const fullPath = resolve(process.cwd(), relativePath);

  if (!existsSync(fullPath)) {
    return {};
  }

  return parseEnvFile(fullPath);
}

export function loadLocalEnv() {
  const result = readLocalEnvFiles();

  for (const [key, value] of Object.entries(result.entries)) {
    process.env[key] = value;
  }

  return result;
}
