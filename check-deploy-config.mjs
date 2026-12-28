import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const envFile = resolve(process.cwd(), ".env.production.local");
let fileContents = "";
try {
  fileContents = await readFile(envFile, "utf8");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

function valueFromFile(name) {
  const line = fileContents
    .split(/\r?\n/)
    .find((entry) => entry.trim().startsWith(`${name}=`));
  if (!line) return "";
  let value = line.slice(line.indexOf("=") + 1).trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1);
  }
  return value;
}

const values = {
  VITE_SUPABASE_URL:
    process.env.VITE_SUPABASE_URL?.trim() || valueFromFile("VITE_SUPABASE_URL"),
  VITE_SUPABASE_PUBLISHABLE_KEY:
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    valueFromFile("VITE_SUPABASE_PUBLISHABLE_KEY"),
};
const missing = Object.entries(values)
  .filter(([, value]) => !value)
  .map(([name]) => name);
const invalid = [];

if (values.VITE_SUPABASE_URL) {
  if (/your-project-ref/i.test(values.VITE_SUPABASE_URL)) {
    invalid.push("VITE_SUPABASE_URL is still a placeholder");
  }
  try {
    if (new URL(values.VITE_SUPABASE_URL).protocol !== "https:") {
      invalid.push("VITE_SUPABASE_URL must use HTTPS");
    }
  } catch {
    invalid.push("VITE_SUPABASE_URL must be a valid URL");
  }
}
if (/your-project-ref|replace_me/i.test(values.VITE_SUPABASE_PUBLISHABLE_KEY)) {
  invalid.push("VITE_SUPABASE_PUBLISHABLE_KEY is still a placeholder");
}

if (missing.length > 0 || invalid.length > 0) {
  if (missing.length > 0) {
    console.error(
      `Missing required settings: ${missing.join(", ")}.`,
    );
  }
  for (const error of invalid) console.error(error);
  console.error(
    "Firebase deploy blocked. Configure valid values in the environment or ignored .env.production.local file.",
  );
  process.exitCode = 1;
}
