import assert from "node:assert/strict";
import { test } from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

import {
  isSafeStorageAvailable,
  removeSafeStorageItem,
} from "@/lib/safe-storage";

const source = ts.createSourceFile(
  "application-form.tsx",
  fs.readFileSync("src/components/competitions/application-form.tsx", "utf8"),
  ts.ScriptTarget.Latest,
  true,
  ts.ScriptKind.TSX,
);

function declaration(name: string) {
  let found: ts.Node | undefined;
  function visit(node: ts.Node) {
    if (
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node)) &&
      node.name?.getText(source) === name
    ) {
      found = node;
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  assert.ok(found, `${name} exists in shipped Web`);
  return found;
}

function evaluate(code: string, context: Record<string, unknown> = {}) {
  const js = ts.transpileModule(code, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return vm.runInNewContext(js, { Error, ...context });
}

function installWindow(value: unknown) {
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value,
  });
}

function restoreWindowAfter(
  t: { after: (callback: () => void) => void },
) {
  const old = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "window", old);
    else Reflect.deleteProperty(globalThis, "window");
  });
}

test("isSafeStorageAvailable distinguishes unavailable storage from an empty store", (t) => {
  restoreWindowAfter(t);

  installWindow({
    get localStorage() {
      throw new Error("synthetic denied");
    },
  });
  assert.equal(isSafeStorageAvailable(), false);

  installWindow({
    localStorage: {
      getItem() {
        throw new Error("synthetic denied");
      },
    },
  });
  assert.equal(isSafeStorageAvailable(), false);

  installWindow({
    localStorage: {
      getItem() {
        return null;
      },
    },
  });
  assert.equal(isSafeStorageAvailable(), true);

  installWindow(undefined);
  assert.equal(isSafeStorageAvailable(), false);
});

test("removeSafeStorageItem reports failure when the entry survives removal", (t) => {
  restoreWindowAfter(t);

  const store = new Map<string, string>([["application-draft:test", "{}"]]);
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    removeItem: () => {},
  };
  installWindow({ localStorage });

  assert.equal(removeSafeStorageItem("application-draft:test"), false);
  assert.equal(store.get("application-draft:test"), "{}");

  localStorage.removeItem = () => {
    store.delete("application-draft:test");
  };
  assert.equal(removeSafeStorageItem("application-draft:test"), true);
  assert.equal(store.has("application-draft:test"), false);
});

test("restoreDraft distinguishes unavailable storage from an empty draft", () => {
  const node = declaration("restoreDraft") as ts.VariableDeclaration;
  for (const available of [true, false]) {
    const notifications: string[] = [];
    const handler = evaluate(node.initializer!.getText(source), {
      useCallback: (fn: unknown) => fn, form: {}, competition: { subTracks: [] }, isTeamMode: false,
      draftStorageKey: "application-draft:test",
      getSafeStorageItem: () => null,
      isSafeStorageAvailable: () => available,
      removeSafeStorageItem: () =>
        assert.fail("missing draft must not attempt removal"),
      toast: {
        error: (message: string) => notifications.push(message),
        success: () =>
          assert.fail("missing draft must not report success"),
      },
    });

    handler(true);
    assert.deepEqual(notifications, [], "automatic recovery is silent for a missing draft");
    handler();

    assert.deepEqual(notifications, [
      available
        ? "没有可恢复的本地草稿"
        : "当前浏览器无法读取本地存储，不能恢复草稿",
    ]);
  }
});
