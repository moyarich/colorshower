import assert from "node:assert/strict";
import { test } from "node:test";
import {
  extractVariableColors,
  indexColorVariables,
  resolveColorExpression,
} from "../packages/colorshower/dist/index.js";

test("resolves cross-file aliases and preserves original ranges", () => {
  const index = indexColorVariables([
    {
      uri: "tokens.css",
      text: ":root { --base: #123456; --brand: var(--base); }",
    },
  ]);
  const source = ".button { color: var(--brand); }";
  const [match] = extractVariableColors(source, index);
  assert.equal(source.slice(match.start, match.end), "var(--brand)");
  assert.equal(match.color.red, 18);
});

test("resolves nested missing-property fallbacks", () => {
  const index = indexColorVariables([]);
  assert.equal(
    resolveColorExpression("var(--missing, var(--other, red))", index).color
      .red,
    255,
  );
});

test("does not guess conflicting declarations or cycles", () => {
  const index = indexColorVariables([
    {
      uri: "tokens.css",
      text: ":root { --a: var(--b); --b: var(--a); --theme: red; } .dark { --theme: blue; }",
    },
  ]);
  assert.equal(resolveColorExpression("var(--a)", index), null);
  assert.equal(resolveColorExpression("var(--theme)", index), null);
});

test("evaluates complete modern color functions", () => {
  const index = indexColorVariables([
    { uri: "a.css", text: ":root { --a: red; }" },
  ]);
  const source = "color-mix(in srgb, var(--a), blue)";
  const [match] = extractVariableColors(source, index);
  assert.equal(match.value, source);
  assert.equal(match.end, source.length);
  assert.equal(match.color.red, 128);
});

test("ignores comments and quoted declarations", () => {
  const index = indexColorVariables([
    {
      uri: "a.css",
      text: '/* --fake: red; */ :root { --real: blue; content: "--fake: red;"; }',
    },
  ]);
  assert.equal(index.has("--fake"), false);
  assert.equal(resolveColorExpression("var(--real)", index).color.blue, 255);
});
