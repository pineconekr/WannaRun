#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = join(ROOT, 'comment-baseline.json');
const USAGE = `usage: node scripts/comments.mjs [--summary|--check|--ratchet]
  (none)     every comment as JSON: file, line, endLine, kind, ownLine, text
  --summary  per-file counts and how many lines deleting them all would shed
  --check    fail when a file has more comments than comment-baseline.json allows
  --ratchet  lower comment-baseline.json to today's counts (never raises it)
Tool directives (@ts-expect-error, eslint-disable, noqa, type: ignore, shebangs) are not counted.`;
const SOURCES = ['frontend/src', 'frontend/tests', 'frontend/vite.config.ts', 'frontend/capacitor.config.ts', 'frontend/index.html', 'backend', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'android', '__pycache__', '.venv']);
const DIRECTIVE = /^(?:\/\/\/?|#|\/\*)\s*(?:@ts-|eslint-|prettier-ignore|noqa|type:\s*ignore|pragma|!|-\*-|<reference)/;

const ts = createRequire(join(ROOT, 'frontend/package.json'))('typescript');

function walk(path, out = []) {
  const full = join(ROOT, path);
  if (!existsSync(full)) return out;
  if (statSync(full).isFile()) { out.push(path); return out; }
  for (const name of readdirSync(full)) {
    if (SKIP_DIRS.has(name)) continue;
    walk(join(path, name).replaceAll('\\', '/'), out);
  }
  return out;
}

function lineOf(text, offset) {
  let line = 1;
  for (let i = 0; i < offset; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function ownLine(text, start, end) {
  const lineStart = text.lastIndexOf('\n', start - 1) + 1;
  const lineEnd = text.indexOf('\n', end);
  const before = text.slice(lineStart, start).trim();
  const after = text.slice(end, lineEnd === -1 ? text.length : lineEnd).trim();
  return (before === '' || before === '{') && (after === '' || after === '}');
}

function record(file, text, start, end, kind) {
  const body = text.slice(start, end);
  if (DIRECTIVE.test(body)) return null;
  return { file, line: lineOf(text, start), endLine: lineOf(text, end), kind, ownLine: ownLine(text, start, end), text: body };
}

function scriptComments(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const seen = new Map();
  const add = ranges => {
    for (const range of ranges ?? []) {
      if (seen.has(range.pos)) continue;
      seen.set(range.pos, record(file, text, range.pos, range.end, range.kind === ts.SyntaxKind.SingleLineCommentTrivia ? 'line' : 'block'));
    }
  };
  const visit = node => {
    if (node.kind !== ts.SyntaxKind.JsxText) {
      add(ts.getLeadingCommentRanges(text, node.pos));
      add(ts.getTrailingCommentRanges(text, node.end));
    }
    for (const child of node.getChildren(source)) visit(child);
  };
  visit(source);
  return [...seen.values()].filter(Boolean);
}

function cssComments(file, text) {
  return [...text.matchAll(/\/\*[\s\S]*?\*\//g)].map(match => record(file, text, match.index, match.index + match[0].length, 'block')).filter(Boolean);
}

function htmlComments(file, text) {
  const html = [...text.matchAll(/<!--[\s\S]*?-->/g)].map(match => record(file, text, match.index, match.index + match[0].length, 'block'));
  const scripts = [...text.matchAll(/<script>([\s\S]*?)<\/script>/g)].flatMap(match => {
    const offset = match.index + '<script>'.length;
    return [...match[1].matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g)].map(inner => record(file, text, offset + inner.index, offset + inner.index + inner[0].length, inner[0].startsWith('//') ? 'line' : 'block'));
  });
  return [...html, ...scripts].filter(Boolean);
}

const PY_HELPER = String.raw`
import ast, io, json, sys, tokenize
out = []
for path in sys.argv[1:]:
    src = open(path, encoding="utf-8").read()
    for tok in tokenize.generate_tokens(io.StringIO(src).readline):
        if tok.type == tokenize.COMMENT:
            out.append({"file": path, "line": tok.start[0], "endLine": tok.end[0], "kind": "line", "col": tok.start[1], "text": tok.string})
    tree = ast.parse(src)
    for node in ast.walk(tree):
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)) and node.body:
            first = node.body[0]
            if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
                out.append({"file": path, "line": first.lineno, "endLine": first.end_lineno, "kind": "docstring", "col": first.col_offset, "text": ast.get_source_segment(src, first)})
print(json.dumps(out, ensure_ascii=False))
`;

function pythonComments(files) {
  if (!files.length) return [];
  const raw = execFileSync('uv', ['run', '--quiet', 'python', '-c', PY_HELPER, ...files], { cwd: ROOT, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 });
  const lines = new Map(files.map(file => [file, readFileSync(join(ROOT, file), 'utf-8').split('\n')]));
  return JSON.parse(raw).flatMap(entry => {
    if (DIRECTIVE.test(entry.text) || (entry.line === 1 && entry.text.startsWith('#!'))) return [];
    const ownLine = entry.kind === 'docstring' || lines.get(entry.file)[entry.line - 1].slice(0, entry.col).trim() === '';
    const { col: _col, ...rest } = entry;
    return [{ ...rest, ownLine }];
  });
}

function inventory() {
  const files = SOURCES.flatMap(source => walk(source));
  const comments = [];
  for (const file of files) {
    const ext = extname(file);
    if (!['.ts', '.tsx', '.mjs', '.css', '.html'].includes(ext)) continue;
    const text = readFileSync(join(ROOT, file), 'utf-8').replaceAll('\r\n', '\n');
    comments.push(...(ext === '.css' ? cssComments(file, text) : ext === '.html' ? htmlComments(file, text) : scriptComments(file, text)));
  }
  comments.push(...pythonComments(files.filter(file => file.endsWith('.py'))));
  return comments.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

function countByFile(comments) {
  const counts = {};
  for (const comment of comments) counts[comment.file] = (counts[comment.file] ?? 0) + 1;
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function shedLines(comments) {
  return comments.reduce((sum, comment) => sum + (comment.ownLine ? comment.endLine - comment.line + 1 : 0), 0);
}

const mode = process.argv[2];
if (mode && !['--summary', '--check', '--ratchet'].includes(mode)) {
  console.error(USAGE);
  process.exit(mode === '--help' ? 0 : 2);
}
const comments = inventory();
if (!mode) {
  process.stdout.write(JSON.stringify(comments, null, 2));
} else if (mode === '--summary') {
  const counts = countByFile(comments);
  for (const [file, count] of Object.entries(counts)) console.log(`${String(count).padStart(4)}  ${file}`);
  console.log(`\n${comments.length} comments in ${Object.keys(counts).length} files; deleting them all sheds ${shedLines(comments)} lines.`);
} else if (mode === '--check' || mode === '--ratchet') {
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf-8')) : {};
  const counts = countByFile(comments);
  const over = Object.entries(counts).filter(([file, count]) => count > (baseline[file] ?? 0));
  if (mode === '--check') {
    for (const [file, count] of over) {
      const added = comments.filter(comment => comment.file === file).map(comment => `    ${file}:${comment.line}  ${comment.text.split('\n')[0].slice(0, 100)}`);
      console.error(`${file}: ${count} comments, baseline allows ${baseline[file] ?? 0}. Comments are banned; express it in code, an ADR (docs/adr) or an issue.\n${added.join('\n')}`);
    }
    if (over.length) process.exit(1);
    const total = Object.values(baseline).reduce((a, b) => a + b, 0);
    console.log(`comments: ${comments.length} (baseline ${total}). OK${comments.length < total ? ' — run --ratchet to lock in the drop.' : ''}`);
  } else {
    if (over.length) { console.error('Refusing to raise the baseline:', over.map(([file]) => file).join(', ')); process.exit(1); }
    writeFileSync(BASELINE, JSON.stringify(counts, null, 2) + '\n');
    console.log(`baseline: ${comments.length} comments in ${Object.keys(counts).length} files.`);
  }
}
