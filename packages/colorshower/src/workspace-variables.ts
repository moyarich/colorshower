import * as vscode from "vscode";
import { indexColorVariables } from "./variables";

const stylesheet = /\.(?:css|scss|less)$/i;
const maxFileBytes = 1024 * 1024;

/** Collect workspace stylesheets and prefer live editor contents over disk. */
export class WorkspaceColorVariables implements vscode.Disposable {
  private readonly sources = new Map<string, string>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private revision = 0;
  private readonly indexed = new Map<
    string,
    { text: string; declarations: ReturnType<typeof indexColorVariables> }
  >();
  private ready: Promise<void>;

  constructor() {
    const watcher = vscode.workspace.createFileSystemWatcher(
      "**/*.{css,scss,less}",
    );
    this.subscriptions.push(
      watcher,
      watcher.onDidCreate(() => this.refresh()),
      watcher.onDidChange(() => this.refresh()),
      watcher.onDidDelete(() => this.refresh()),
      vscode.workspace.onDidChangeWorkspaceFolders(() => this.refresh()),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration("colorshower.variables")) this.refresh();
      }),
    );
    this.ready = this.scan(++this.revision);
  }

  private refresh() {
    this.ready = this.scan(++this.revision);
  }

  private async scan(revision: number) {
    const config = vscode.workspace.getConfiguration("colorshower.variables");
    const include = config.get("include", "**/*.{css,scss,less}");
    const exclude = config.get("exclude", "**/{node_modules,dist,.git}/**");
    const sources = new Map<string, string>();
    try {
      if (config.get("enabled", true)) {
        const files = await vscode.workspace.findFiles(include, exclude, 2000);
        for (let start = 0; start < files.length; start += 16) {
          if (revision !== this.revision) return;
          await Promise.all(
            files.slice(start, start + 16).map(async (uri) => {
              try {
                if ((await vscode.workspace.fs.stat(uri)).size > maxFileBytes)
                  return;
                const bytes = await vscode.workspace.fs.readFile(uri);
                if (bytes.length <= maxFileBytes) {
                  sources.set(uri.toString(), new TextDecoder().decode(bytes));
                }
              } catch {
                // A file may disappear or be unavailable in a virtual workspace.
              }
            }),
          );
        }
      }
    } catch {
      // Monaco hosts may not provide workspace file discovery.
    }
    if (revision !== this.revision) return;
    this.sources.clear();
    for (const [uri, text] of sources) this.sources.set(uri, text);
  }

  async index(document: vscode.TextDocument) {
    let pending = this.ready;
    await pending;
    while (pending !== this.ready) {
      pending = this.ready;
      await pending;
    }
    const sources = new Map(this.sources);
    for (const open of vscode.workspace.textDocuments) {
      if (
        stylesheet.test(open.uri.path) ||
        /^(css|scss|less)$/.test(open.languageId)
      ) {
        const text = open.getText();
        if (text.length <= maxFileBytes) sources.set(open.uri.toString(), text);
        else sources.delete(open.uri.toString());
      }
    }
    sources.set(document.uri.toString(), document.getText());
    const merged: ReturnType<typeof indexColorVariables> = new Map();
    for (const uri of this.indexed.keys()) {
      if (!sources.has(uri)) this.indexed.delete(uri);
    }
    for (const [uri, text] of sources) {
      let entry = this.indexed.get(uri);
      if (!entry || entry.text !== text) {
        entry = { text, declarations: indexColorVariables([{ uri, text }]) };
        this.indexed.set(uri, entry);
      }
      for (const [name, declarations] of entry.declarations) {
        const candidates = merged.get(name) ?? [];
        candidates.push(...declarations);
        merged.set(name, candidates);
      }
    }
    return merged;
  }

  dispose() {
    this.revision++;
    this.indexed.clear();
    for (const subscription of this.subscriptions) subscription.dispose();
    this.sources.clear();
  }
}
