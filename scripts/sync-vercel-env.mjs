import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { loadLocalEnv, readEnvFile } from "./lib/load-env.mjs";

const DEFAULT_TARGETS = ["production"];
const EXCLUDED_KEYS = new Set(["VERCEL_TOKEN", "VERCEL_SCOPE"]);
const SENSITIVE_KEY_PATTERN = /(TOKEN|SECRET|PASSWORD|PRIVATE|API_KEY|ACCESS_KEY|AUTH)/i;

function parseArgs(argv) {
  const options = {
    all: false,
    dryRun: false,
    targets: [...DEFAULT_TARGETS],
    keys: []
  };

  for (const arg of argv) {
    if (arg === "--all") {
      options.all = true;
      continue;
    }

    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }

    if (arg.startsWith("--targets=")) {
      const value = arg.slice("--targets=".length);
      options.targets = value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
      continue;
    }

    options.keys.push(arg);
  }

  if (options.targets.length === 0) {
    throw new Error("No Vercel targets provided. Use --targets=production,preview");
  }

  return options;
}

function getKeysToSync(options, localEntries) {
  if (options.keys.length > 0) {
    return [...new Set(options.keys)].filter((key) => !EXCLUDED_KEYS.has(key));
  }

  if (options.all) {
    return Object.keys(localEntries)
      .filter((key) => !EXCLUDED_KEYS.has(key))
      .sort();
  }

  const exampleEntries = readEnvFile(".env.example");

  if (Object.keys(exampleEntries).length > 0) {
    return Object.keys(exampleEntries)
      .filter((key) => !EXCLUDED_KEYS.has(key))
      .sort();
  }

  console.log("No .env.example found, defaulting to all local env variables.");
  return Object.keys(localEntries)
    .filter((key) => !EXCLUDED_KEYS.has(key))
    .sort();
}

function ensureVercelCliAvailable() {
  const result = spawnSync("vercel", ["--version"], {
    cwd: process.cwd(),
    encoding: "utf8"
  });

  if (result.error) {
    throw new Error(
      "Vercel CLI is not available. Install it first with `yarn global add vercel` or `npm i -g vercel`."
    );
  }

  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || "Failed to run `vercel --version`.");
  }
}

function ensureProjectLinked() {
  const projectFile = resolve(process.cwd(), ".vercel/project.json");

  if (!existsSync(projectFile)) {
    throw new Error("Project is not linked to Vercel yet. Run `vercel link` in this folder first.");
  }
}

function isSensitiveKey(key) {
  return SENSITIVE_KEY_PATTERN.test(key);
}

function canUseSensitiveFlag(target) {
  return target === "production" || target === "preview";
}

function buildGlobalArgs() {
  const args = [];

  if (process.env.VERCEL_TOKEN) {
    args.push("--token", process.env.VERCEL_TOKEN);
  }

  if (process.env.VERCEL_SCOPE) {
    args.push("--scope", process.env.VERCEL_SCOPE);
  }

  return args;
}

function syncKeyToTarget(key, value, target) {
  const args = ["env", "add", key, target, "--force"];

  if (isSensitiveKey(key) && canUseSensitiveFlag(target)) {
    args.push("--sensitive");
  }

  args.push(...buildGlobalArgs());

  const result = spawnSync("vercel", args, {
    cwd: process.cwd(),
    encoding: "utf8",
    input: value
  });

  if (result.status !== 0) {
    const details = [result.stderr, result.stdout].filter(Boolean).join("\n").trim();
    throw new Error(details || `Failed to sync ${key} to ${target}.`);
  }
}

const options = parseArgs(process.argv.slice(2));
const { entries, loadedFiles } = loadLocalEnv();
const keysToSync = getKeysToSync(options, entries);

if (loadedFiles.length === 0) {
  throw new Error("No .env or .env.local file found in the project root.");
}

if (keysToSync.length === 0) {
  throw new Error("No environment variables selected for sync.");
}

const missingKeys = keysToSync.filter((key) => !(key in entries));

if (missingKeys.length > 0) {
  throw new Error(
    `Missing local values for: ${missingKeys.join(", ")}. Fill them in .env or .env.local first.`
  );
}

console.log(
  `Loaded env files: ${loadedFiles.map((item) => item.path.split("/").pop()).join(", ")}`
);
console.log(`Targets: ${options.targets.join(", ")}`);
console.log(`Variables: ${keysToSync.join(", ")}`);

if (options.dryRun) {
  for (const target of options.targets) {
    for (const key of keysToSync) {
      const suffix = isSensitiveKey(key) && canUseSensitiveFlag(target) ? " [sensitive]" : "";
      console.log(`[dry-run] ${target} <- ${key}${suffix}`);
    }
  }

  console.log("Dry run complete.");
  process.exit(0);
}

ensureVercelCliAvailable();
ensureProjectLinked();

for (const target of options.targets) {
  for (const key of keysToSync) {
    const suffix = isSensitiveKey(key) && canUseSensitiveFlag(target) ? " [sensitive]" : "";
    console.log(`Syncing ${key} -> ${target}${suffix}`);
    syncKeyToTarget(key, entries[key], target);
  }
}

console.log("Vercel environment sync complete.");
