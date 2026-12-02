import { parseCssColor } from "@moyarich/css-color-parser";

/** A source document supplied by an editor host. */
export interface ColorVariableDocument {
  uri: string;
  text: string;
}

/** A possible custom property declaration, not a computed cascade value. */
export interface ColorVariableDeclaration {
  uri: string;
  name: string;
  value: string;
  start: number;
  end: number;
}

// Mask comments and quoted strings while retaining UTF-16 offsets.
function mask(source: string) {
  return source.replace(
    /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/g,
    (value) => " ".repeat(value.length),
  );
}

/** Index simple CSS declarations without requiring a DOM or editor API. */
export function indexColorVariables(
  documents: readonly ColorVariableDocument[],
) {
  const declarations = new Map<string, ColorVariableDeclaration[]>();
  for (const { uri, text } of documents) {
    const masked = mask(text);
    for (const match of masked.matchAll(/(?:^|[;{])\s*(--[\w-]+)\s*:/g)) {
      const name = match[1];
      if (!name) continue;
      const start = match.index + match[0].lastIndexOf(name);
      const valueStart = match.index + match[0].length;
      let end = valueStart;
      let depth = 0;
      while (end < masked.length) {
        const character = masked.charAt(end);
        if (character === "(") depth++;
        if (character === ")") depth--;
        if (depth === 0 && /[;}]/.test(character)) break;
        if (character === "{") break;
        end++;
      }
      const value = text
        .slice(valueStart, end)
        .replace(/\/\*[\s\S]*?\*\//g, " ")
        .replace(/\s*!important\s*$/i, "")
        .trim();
      const entries = declarations.get(name) ?? [];
      entries.push({ uri, name, value, start, end: start + name.length });
      declarations.set(name, entries);
    }
  }
  return declarations;
}

/** Resolve an unambiguous expression using an indexed set of declarations.
 * Conflicting declarations and cycles are deliberately not guessed.
 */
export function resolveColorExpression(
  expression: string,
  declarations: ReadonlyMap<string, readonly ColorVariableDeclaration[]>,
) {
  let remaining = 4096;
  const resolve = (
    value: string,
    visiting: ReadonlySet<string>,
    depth: number,
  ): string | null => {
    if (--remaining < 0 || depth > 64 || value.length > 65536) return null;
    const pattern = /\bvar\(/gi;
    let match: RegExpExecArray | null;
    let result = "";
    let cursor = 0;
    while ((match = pattern.exec(value))) {
      const start = match.index;
      let end = pattern.lastIndex;
      let nesting = 1;
      let comma = -1;
      for (; end < value.length && nesting; end++) {
        if (value[end] === "(") nesting++;
        if (value[end] === ")") nesting--;
        if (value[end] === "," && nesting === 1 && comma < 0) comma = end;
      }
      if (nesting) return null;
      const name = value
        .slice(pattern.lastIndex, comma < 0 ? end - 1 : comma)
        .trim();
      if (!/^--[\w-]+$/.test(name) || visiting.has(name)) return null;
      const candidates = declarations.get(name) ?? [];
      const values = new Set(candidates.map((candidate) => candidate.value));
      if (values.size > 1) return null;
      const next = new Set(visiting).add(name);
      const candidate = candidates[0];
      const replacement = candidate
        ? resolve(candidate.value, next, depth + 1)
        : comma >= 0
          ? resolve(value.slice(comma + 1, end - 1), visiting, depth + 1)
          : null;
      if (replacement === null) return null;
      result += value.slice(cursor, start) + replacement;
      if (result.length > 65536) return null;
      cursor = end;
      pattern.lastIndex = end;
    }
    return result + value.slice(cursor);
  };
  const resolved = resolve(expression, new Set(), 0);
  return resolved === null ? null : parseCssColor(resolved.trim());
}

/** Extract variable-dependent color expressions with original source ranges. */
export function extractVariableColors(
  source: string,
  declarations: ReadonlyMap<string, readonly ColorVariableDeclaration[]>,
) {
  const matches = [];
  const pattern =
    /\b(?:var|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/gi;
  const masked = mask(source);
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(masked))) {
    const start = match.index;
    let end = pattern.lastIndex;
    let depth = 1;
    for (; end < masked.length && depth; end++) {
      if (masked[end] === "(") depth++;
      if (masked[end] === ")") depth--;
      if (masked[end] === ";" || masked[end] === "{") break;
    }
    if (depth) continue;
    const value = source.slice(start, end);
    if (!/\bvar\(/i.test(value)) continue;
    const parsed = resolveColorExpression(value, declarations);
    if (parsed) {
      matches.push({ ...parsed, value, start, end });
      pattern.lastIndex = end;
    }
  }
  return matches;
}
