import assert from "node:assert/strict";
import { test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";
import { awardLevelTextRule } from "@/lib/award-level-text";

test("award text follows single-line API normalization and UTF-16 boundaries", () => {
  for (const n of [119, 120, 121]) {
    assert.equal(awardLevelTextRule.measure("  " + "奖".repeat(n) + " "), n);
  }
  assert.equal(awardLevelTextRule.measure("🏅".repeat(60)), 120);
  assert.equal(awardLevelTextRule.measure("甲   乙"), 3);
  assert.equal(awardLevelTextRule.measure(""), 0);
});

test("limited controls preserve paste, composition and loaded values and clear stale errors", async (t) => {
  const dom = new JSDOM("<!doctype html><body></body>");
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  t.after(() => dom.window.close());
  const { render, fireEvent } = await import("@testing-library/react");
  const { LimitedInput, LimitedTextarea, useLimitedText } = await import("@/components/ui/limited-input");
  for (const multiline of [false, true]) {
    function Field() {
      const field = useLimitedText({ max: 3 }, "1234");
      return h("div", null,
        multiline ? h(LimitedTextarea, field.props) : h(LimitedInput, field.props),
        h("button", { disabled: field.invalid, onClick: () => field.setServerError("字段错误") }, "保存"));
    }
    const view = render(h(Field));
    const input = view.getByRole("textbox") as HTMLInputElement | HTMLTextAreaElement;
    const save = view.getByRole("button") as HTMLButtonElement;
    assert.equal(input.value, "1234");
    assert.equal(save.disabled, true);
    assert.equal(input.hasAttribute("maxlength"), false);
    fireEvent.compositionStart(input);
    fireEvent.input(input, { target: { value: "拼音输入" }, isComposing: true });
    assert.equal(input.value, "拼音输入");
    fireEvent.compositionEnd(input);
    fireEvent.input(input, { target: { value: "中🏅" } });
    assert.equal(save.disabled, false);
    fireEvent.click(save);
    assert.match(input.ownerDocument.getElementById(input.getAttribute("aria-describedby")!)!.textContent!, /字段错误/);
    fireEvent.input(input, { inputType: "insertFromPaste", target: { value: "中🏅文" } });
    assert.equal(input.value, "中🏅文");
    assert.equal(input.getAttribute("aria-invalid"), "true");
    fireEvent.change(input, { target: { value: "" } });
    assert.equal(save.disabled, false);
    assert.equal(view.queryByText("字段错误"), null);
    view.unmount();
  }
});
