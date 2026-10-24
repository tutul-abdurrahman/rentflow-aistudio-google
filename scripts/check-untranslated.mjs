#!/usr/bin/env node
/**
 * RentFlow — untranslated-Bangla gate.
 *
 * Usage:
 *   node scripts/check-untranslated.mjs            # check against the baseline
 *   node scripts/check-untranslated.mjs --update   # rewrite the baseline
 *
 * Why it exists
 * -------------
 * The app is bilingual. Every user-visible string lives at its call site as
 * t('বাংলা', 'English') (or pick(lang, 'বাংলা', 'English')), so the Bangla and
 * the English can never drift apart. The trap this script closes: a Bangla
 * string that is NOT wrapped in t()/pick() renders Bangla in English mode and
 * nothing complains. This gate makes that a build failure.
 *
 * How a file is read
 * ------------------
 * The file is parsed with the TypeScript compiler the repo already depends on,
 * so JSX text, template literals and comments are understood properly:
 *
 *   - comments are ignored (they are prose, not UI);
 *   - the arguments of every t(...) / pick(...) call are ignored — those are
 *     the translated strings;
 *   - everything else that carries a Bangla character (\u0980-\u09FF) is a
 *     finding.
 *
 * A template literal's ${...} holes are code, not text, so a t() call inside
 * one is ignored exactly like a t() call in plain code:
 *
 *   `${t('এর বিল', ' bills')}`   -> ignored
 *   `${fmt.month(m)} টাকা`        -> 'টাকা' is a finding
 *
 * The baseline
 * ------------
 * scripts/untranslated-baseline.json lists the accepted occurrences as
 * { file, line, text }. The comparison uses the multiset of `text` values per
 * file; `line` is recorded for humans only, so editing a file above a finding
 * does not break the gate. A finding that is new, changed or gone makes the
 * script exit 1 — a reviewer updates the baseline deliberately.
 *
 * Exit codes: 0 = the set of findings matches the baseline, 1 = it does not.
 */

import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const BASELINE_PATH = join(HERE, 'untranslated-baseline.json');
const SCAN_DIRS = ['src/screens', 'src/components'];

/** A Bangla run: one or more Bangla characters, optionally joined by spaces. */
const BANGLA_RUN = /[\u0980-\u09FF](?:[ \t\u0964]*[\u0980-\u09FF])*/gu;

/** The translation helpers whose arguments are already translated. */
const TRANSLATION_FNS = new Set(['t', 'pick']);

/** Does this import specifier point at the language layer? */
function isI18nSpecifier(specifier) {
  return /(^|\/)i18n(\/index)?(\.ts)?$/.test(specifier);
}

/** The names a file imports from the language layer. */
function i18nBindings(sourceFile) {
  const names = new Set();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const specifier = statement.moduleSpecifier;
    if (!ts.isStringLiteral(specifier) || !isI18nSpecifier(specifier.text)) continue;
    const clause = statement.importClause;
    if (!clause) continue;
    if (clause.name) names.add(clause.name.text);
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) {
      for (const element of bindings.elements) names.add(element.name.text);
    }
  }
  return names;
}

/** Is this node a piece of user-visible text? */
function isTextNode(node) {
  return (
    ts.isStringLiteral(node) ||
    ts.isNoSubstitutionTemplateLiteral(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node) ||
    ts.isJsxText(node)
  );
}

/**
 * Every Bangla run in one file.
 * Returns [{ file, line, text }] with 1-based lines, ordered by position.
 */
function findBanglaRuns(sourceFile, relPath) {
  const text = sourceFile.getFullText();
  const bindings = i18nBindings(sourceFile);
  // `t` comes from useI18n(), `pick` is imported by name. A file that never
  // touches the language layer has no translated strings to skip.
  const trusted = bindings.size > 0;
  const runs = [];

  const record = (node) => {
    const start = node.getStart(sourceFile);
    const raw = text.slice(start, node.end);
    BANGLA_RUN.lastIndex = 0;
    let match;
    while ((match = BANGLA_RUN.exec(raw)) !== null) {
      const position = start + match.index;
      const { line } = sourceFile.getLineAndCharacterOfPosition(position);
      runs.push({ file: relPath, line: line + 1, text: match[0] });
      if (match.index === BANGLA_RUN.lastIndex) BANGLA_RUN.lastIndex += 1;
    }
  };

  const visit = (node) => {
    if (
      trusted &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      TRANSLATION_FNS.has(node.expression.text)
    ) {
      // The whole call is translated — do not look inside it.
      return;
    }
    if (isTextNode(node)) {
      record(node);
      return;
    }
    ts.forEachChild(node, visit);
  };

  ts.forEachChild(sourceFile, visit);
  return runs;
}

/** Every .tsx file under a directory, recursively. */
function collectFiles(dir) {
  const absolute = join(ROOT, dir);
  if (!existsSync(absolute)) return [];
  const out = [];
  for (const entry of readdirSync(absolute, { withFileTypes: true })) {
    const child = join(absolute, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(join(dir, entry.name)));
    else if (entry.name.endsWith('.tsx')) out.push(child);
  }
  return out;
}

/** The repo-relative path with forward slashes, so the baseline is portable. */
function repoPath(absolute) {
  return relative(ROOT, absolute).split(sep).join('/');
}

/** Scan every screen and component. */
function scan() {
  const findings = [];
  for (const dir of SCAN_DIRS) {
    for (const file of collectFiles(dir)) {
      const relPath = repoPath(file);
      const sourceFile = ts.createSourceFile(
        relPath,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
        ts.ScriptKind.TSX,
      );
      findings.push(...findBanglaRuns(sourceFile, relPath));
    }
  }
  findings.sort(
    (a, b) => a.file.localeCompare(b.file) || a.line - b.line || a.text.localeCompare(b.text),
  );
  return findings;
}

/** Print one finding per line. */
function printFindings(findings) {
  for (const finding of findings) {
    console.log(`  ${finding.file}:${finding.line}  ${finding.text}`);
  }
}

function main() {
  const update = process.argv.includes('--update');
  const findings = scan();

  if (update || !existsSync(BASELINE_PATH)) {
    writeFileSync(BASELINE_PATH, `${JSON.stringify(findings, null, 2)}\n`, 'utf8');
    console.log(
      update
        ? `baseline updated — ${findings.length} accepted occurrence(s) written to ${repoPath(BASELINE_PATH)}`
        : `no baseline yet — ${findings.length} occurrence(s) written to ${repoPath(BASELINE_PATH)}`,
    );
    console.log('review it, commit it, then re-run the check.');
    return 0;
  }

  let baseline;
  try {
    baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
  } catch (error) {
    console.error(`could not read ${repoPath(BASELINE_PATH)}: ${error.message}`);
    return 1;
  }
  if (!Array.isArray(baseline)) {
    console.error(`${repoPath(BASELINE_PATH)} must be a JSON array of { file, line, text }.`);
    return 1;
  }

  // The baseline holds a multiset of texts per file. A finding is accepted
  // while the baseline still has an unused entry with the same file + text.
  const pool = new Map();
  for (const entry of baseline) {
    const key = `${entry.file} ${entry.text}`;
    pool.set(key, (pool.get(key) ?? 0) + 1);
  }

  const added = [];
  const used = new Map();
  for (const finding of findings) {
    const key = `${finding.file} ${finding.text}`;
    const taken = used.get(key) ?? 0;
    if (taken < (pool.get(key) ?? 0)) {
      used.set(key, taken + 1);
    } else {
      added.push(finding);
    }
  }

  const removed = [];
  const usedBaseline = new Map();
  for (const entry of baseline) {
    const key = `${entry.file} ${entry.text}`;
    const taken = usedBaseline.get(key) ?? 0;
    if (taken < (used.get(key) ?? 0)) {
      usedBaseline.set(key, taken + 1);
    } else {
      removed.push(entry);
    }
  }

  if (added.length === 0 && removed.length === 0) {
    console.log(
      `untranslated-Bangla check OK — ${findings.length} accepted occurrence(s), baseline unchanged.`,
    );
    return 0;
  }

  console.log('untranslated-Bangla check FAILED — the set of findings differs from the baseline.');
  console.log('');
  if (added.length > 0) {
    console.log(`NEW (${added.length}) — not in the baseline:`);
    printFindings(added);
    console.log('');
  }
  if (removed.length > 0) {
    console.log(`GONE (${removed.length}) — in the baseline, no longer in the source:`);
    for (const entry of removed) {
      console.log(`  ${entry.file}:${entry.line}  ${entry.text}`);
    }
    console.log('');
  }
  console.log("Wrap every new string in t('বাংলা', 'English'), or accept it deliberately by running");
  console.log('`node scripts/check-untranslated.mjs --update` and committing the baseline.');
  return 1;
}

process.exit(main());
