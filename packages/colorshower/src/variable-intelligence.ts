import * as vscode from "vscode";
import { SUPPORTED_LANGUAGE_IDS } from "./languages";
import { resolveColorExpression } from "./variables";
import type { WorkspaceColorVariables } from "./workspace-variables";

function enabled(document: vscode.TextDocument, feature: string) {
  const config = vscode.workspace.getConfiguration(
    "colorshower.variables",
    document.uri,
  );
  return (
    config.get("enabled", true) &&
    config.get(feature, feature === "autocomplete")
  );
}

function referenceAt(document: vscode.TextDocument, position: vscode.Position) {
  const line = document.lineAt(position.line).text;
  for (const match of line.matchAll(/\bvar\(\s*(--[\w-]+)/gi)) {
    const name = match[1];
    if (!name) continue;
    const start = match.index + match[0].lastIndexOf(name);
    const end = start + name.length;
    if (position.character >= start && position.character <= end) return name;
  }
  return undefined;
}

function colorText(color: {
  red: number;
  green: number;
  blue: number;
  alpha: number;
}) {
  return `rgba(${color.red}, ${color.green}, ${color.blue}, ${color.alpha})`;
}

/** Register color-specific IntelliSense using the shared workspace index. */
export function registerVariableIntelligence(
  workspace: WorkspaceColorVariables,
) {
  const languages = [...SUPPORTED_LANGUAGE_IDS];
  return [
    vscode.languages.registerCompletionItemProvider(
      languages,
      {
        async provideCompletionItems(document, position, token) {
          if (!enabled(document, "autocomplete")) return;
          const prefix = document
            .lineAt(position.line)
            .text.slice(0, position.character);
          const match = /\bvar\(\s*(--[\w-]*|-)?$/i.exec(prefix);
          if (!match) return;
          const index = await workspace.index(document);
          if (token.isCancellationRequested) return;
          const range = new vscode.Range(
            position.translate(0, -(match[1]?.length ?? 0)),
            position,
          );
          const items: vscode.CompletionItem[] = [];
          for (const [name] of index) {
            const parsed = resolveColorExpression(`var(${name})`, index);
            if (!parsed) continue;
            const item = new vscode.CompletionItem(
              name,
              vscode.CompletionItemKind.Color,
            );
            item.detail = colorText(parsed.color);
            item.documentation = item.detail;
            item.range = range;
            items.push(item);
          }
          return items;
        },
      },
      "-",
      "(",
    ),
    vscode.languages.registerHoverProvider(languages, {
      async provideHover(document, position, token) {
        if (!enabled(document, "hover")) return;
        const name = referenceAt(document, position);
        if (!name) return;
        const index = await workspace.index(document);
        if (token.isCancellationRequested) return;
        const candidates = index.get(name);
        if (!candidates?.length) return;
        const parsed = resolveColorExpression(`var(${name})`, index);
        if (!parsed) return;
        const content = new vscode.MarkdownString();
        content.appendText("ColorShower: " + name);
        content.appendCodeblock(colorText(parsed.color), "css");
        for (const candidate of candidates.slice(0, 20)) {
          content.appendCodeblock(`${name}: ${candidate.value};`, "css");
          content.appendText(vscode.Uri.parse(candidate.uri).path + "\n");
        }
        return new vscode.Hover(content);
      },
    }),
    vscode.languages.registerDefinitionProvider(languages, {
      async provideDefinition(document, position, token) {
        if (!enabled(document, "goToDefinition")) return;
        const name = referenceAt(document, position);
        if (!name) return;
        const index = await workspace.index(document);
        if (!resolveColorExpression(`var(${name})`, index)) return;
        const locations: vscode.Location[] = [];
        for (const candidate of index.get(name) ?? []) {
          if (token.isCancellationRequested) return;
          try {
            const target = await vscode.workspace.openTextDocument(
              vscode.Uri.parse(candidate.uri),
            );
            if (target.getText().slice(candidate.start, candidate.end) !== name)
              continue;
            locations.push(
              new vscode.Location(
                target.uri,
                new vscode.Range(
                  target.positionAt(candidate.start),
                  target.positionAt(candidate.end),
                ),
              ),
            );
          } catch {
            // The indexed document may have been removed.
          }
        }
        return locations.length ? locations : undefined;
      },
    }),
  ];
}
