#!/usr/bin/env node
/**
 * 从上游拉取 configfull.yaml，更新 configfull.js 的 rule-providers 和 rules
 * 上游：https://github.com/Lanlan13-14/Rules (configfull.yaml)
 *      https://github.com/powerfullz/override-rules (convert.js，用于参考)
 */

import { writeFileSync, readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import yaml from "js-yaml";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

const CONFIGFULL_RAW = "https://raw.githubusercontent.com/Lanlan13-14/Rules/main/configfull.yaml";

const ruleAnchorMap = {
  domain: { type: "http", interval: 86400, behavior: "domain", format: "mrs" },
  ip: { type: "http", interval: 86400, behavior: "ipcidr", format: "mrs" },
};

async function fetchText(url) {
  const res = await fetch(url, { headers: { "User-Agent": "sync-upstream/1.0" } });
  if (!res.ok) throw new Error(`Fetch failed ${url}: ${res.status}`);
  return res.text();
}

function providersToJs(providers) {
  const pairs = Object.entries(providers).map(([name, p]) => {
    const useIp = p.behavior === "ipcidr" || /_(ip|asn)$/.test(name);
    const anchor = useIp ? "ip" : "domain";
    const key = /^[a-zA-Z_][\w]*$/.test(name) ? name : JSON.stringify(name);
    return `    ${key}: { ...ruleAnchor.${anchor}, url: ${JSON.stringify(p.url)} }`;
  });
  return "{\n" + pairs.join(",\n") + "\n  }";
}

function rulesToJs(rules) {
  return "[\n" + rules.map((r) => `    ${JSON.stringify(r)}`).join(",\n") + "\n  ]";
}

function replaceBlock(content, marker, newContent) {
  const startPattern = `const ${marker} = `;
  const idx = content.indexOf(startPattern);
  if (idx === -1) return content;
  const start = idx + startPattern.length;
  const opener = marker === "ruleProviders" ? "{" : "[";
  const closer = marker === "ruleProviders" ? "}" : "]";
  let depth = 0;
  let i = start - 1;
  for (; i < content.length; i++) {
    const c = content[i];
    if (c === opener) depth++;
    else if (c === closer) {
      depth--;
      if (depth === 0) break;
    }
  }
  return content.slice(0, start) + newContent + content.slice(i + 1);
}

async function main() {
  console.log("Fetching configfull.yaml...");
  const yamlText = await fetchText(CONFIGFULL_RAW);
  const doc = yaml.load(yamlText, { schema: yaml.JSON_SCHEMA });

  const rawRp = doc["rule-providers"];
  const rawRules = doc.rules;
  if (!rawRp || !Array.isArray(rawRules)) {
    console.warn("Missing rule-providers or rules in yaml");
    return;
  }

  const providers = {};
  for (const [name, val] of Object.entries(rawRp)) {
    if (!val || typeof val !== "object") continue;
    const url = val.url;
    if (!url) continue;
    const isIp = val.behavior === "ipcidr" || /_(ip|asn)$/.test(name);
    providers[name] = { ...ruleAnchorMap[isIp ? "ip" : "domain"], url };
  }

  let rules = rawRules.filter(Boolean).map((r) => (typeof r === "string" ? r : String(r)));
  if (!rules.some((r) => r.includes("DST-PORT,22"))) {
    const matchIdx = rules.findIndex((r) => r.startsWith("MATCH,"));
    rules = matchIdx >= 0 ? [...rules.slice(0, matchIdx), "DST-PORT,22,SSH(22端口)", ...rules.slice(matchIdx)] : [...rules, "DST-PORT,22,SSH(22端口)"];
  }

  const configPath = join(ROOT, "configfull.js");
  let content = readFileSync(configPath, "utf-8");
  content = replaceBlock(content, "ruleProviders", providersToJs(providers));
  content = replaceBlock(content, "baseRules", rulesToJs(rules));
  writeFileSync(configPath, content, "utf-8");
  console.log("Updated configfull.js");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
