import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { JSDOM } from "jsdom";
import { createElement as h } from "react";

let render, fireEvent, waitFor, act, HallOfFameStatusCardView;

before(async () => {
  const dom = new JSDOM("<!doctype html><body></body>", {
    url: "http://localhost/me/hall-of-fame", pretendToBeVisual: true,
  });
  const win = dom.window;
  // JSDOM lacks the SVG path measurements used by the submit button spinner.
  win.SVGElement.prototype.getTotalLength = () => 1;
  win.SVGElement.prototype.getPointAtLength = x => ({ x, y: 0 });
  for (const key of ["window", "document", "HTMLElement", "HTMLInputElement", "Node",
    "EventTarget", "Event", "NodeFilter", "Element", "MutationObserver", "CustomEvent", "getComputedStyle",
    "requestAnimationFrame", "cancelAnimationFrame"]) {
    globalThis[key] = win[key];
  }
  after(() => win.close());
  ({ render, fireEvent, waitFor, act } = await import("@testing-library/react"));
  ({ HallOfFameStatusCardView } = await import("@/components/profile/hall-of-fame-status-card"));
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  globalThis.createImageBitmap = async () => ({ width: 80, height: 100, close() {} });
  win.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {} });
  win.HTMLCanvasElement.prototype.toBlob = callback => callback(new Blob(["test"]));
});

const entry = {
  id: "case", displayName: "合成姓名", displayGrade: "2025", displayCollege: "合成学院",
  displayMajor: "合成专业", status: "invited", tag: "合成标签", revision: 0,
};

test("a stale invitation drops its selected photo and consent without replaying the PUT", async t => {
  const requests = [];
  const refresh = t.mock.fn();
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url === "/api/uploads") {
      assert.equal(init.method, "POST");
      return Response.json({ files: [{ photoKey: "old-photo", photoThumbKey: "old-thumb" }] }, { status: 201 });
    }
    assert.equal(url, "/api/me/hall-of-fame");
    assert.equal(init.method, "PUT");
    requests.push(JSON.parse(init.body));
    return Response.json({ message: "记录已变化" }, { status: 409 });
  });
  const card = current => h(HallOfFameStatusCardView, { entry: current, userId: "student", userName: "合成姓名", onRefresh: refresh });
  const view = render(card(entry));
  t.after(() => view.unmount());
  const consent = () => view.getByRole("checkbox");
  fireEvent.click(consent());
  await act(async () => fireEvent.change(view.container.querySelector("#hof-first-photo-input"), {
    target: { files: [new File(["image"], "photo.png", { type: "image/png" })] },
  }));
  await view.findByText(/已上传待提交/);
  assert.equal(requests.length, 0);
  assert.equal(consent().getAttribute("aria-checked"), "false");
  fireEvent.click(consent());
  assert.equal(consent().getAttribute("aria-checked"), "true");
  fireEvent.submit(view.container.querySelector("form"));
  await waitFor(() => assert.equal(refresh.mock.callCount(), 1, view.queryByRole("alert")?.textContent));
  assert.equal(requests[0].expectedRevision, 0);
  assert.equal(requests[0].photoKey, "old-photo");
  assert.ok(!view.queryByRole("button", { name: "提交资料进入审核" }));
  view.rerender(card({ ...entry, revision: 2, displayName: "本轮姓名" }));
  assert.ok(view.getByDisplayValue("本轮姓名"));
  assert.equal(consent().getAttribute("aria-checked"), "false");
  assert.ok(!view.queryByText(/已上传待提交/));
  assert.equal(requests.length, 1);
});

test("missing revision requires a refresh before selecting a photo", t => {
  const view = render(h(HallOfFameStatusCardView, { entry: { ...entry, revision: null }, onRefresh() {} }));
  t.after(() => view.unmount());
  assert.ok(!view.container.querySelector("#hof-first-photo-input"));
  assert.ok(view.getByRole("button", { name: "刷新资料" }));
});

const candidate = {
  ...entry, revision: 3, eventYear: 2026, status: "candidate", photoReviewStatus: "pending",
  publicConsentAt: "2026-01-01T00:00:00Z", currentPhotoRequestId: "851ab50d-9a64-4dc0-9ab9-349fb34f6fe8",
  pendingPortraitPreviewUrl: "/api/uploads?key=uploads%2Fprivate%2Fhall_portrait%2Fstudent%2Fthumb.webp",
};

for (const status of ["pending", "approved"]) {
  test(`candidate explicitly retains the ${status} photo when editing text`, async t => {
    const requests = [];
    t.mock.method(globalThis, "fetch", async (url, init) => {
      requests.push([url, init.method, JSON.parse(init.body)]);
      return Response.json({ id: entry.id, status: "candidate", revision: 4 });
    });
    const refresh = t.mock.fn();
    const view = render(h(HallOfFameStatusCardView, {
      entry: { ...candidate, photoReviewStatus: status }, onRefresh: refresh,
    }));
    t.after(() => view.unmount());
    fireEvent.click(view.getByRole("button", { name: "修改待审资料" }));
    assert.match(view.getByText("本轮入选年份").parentNode.textContent, /2026 年/);
    assert.ok(!view.queryByText("学生编号"));
    const checkbox = view.getByRole("checkbox");
    assert.equal(checkbox.getAttribute("aria-checked"), "false");
    fireEvent.change(view.container.querySelector("#hof-bio"), { target: { value: "仅修改简介" } });
    fireEvent.click(checkbox);
    fireEvent.submit(view.container.querySelector("form"));
    await waitFor(() => assert.equal(refresh.mock.callCount(), 1));
    assert.deepEqual(requests, [["/api/me/hall-of-fame", "PUT", {
      displayName: entry.displayName, displayGrade: entry.displayGrade, displayCollege: entry.displayCollege,
      displayMajor: entry.displayMajor, tag: entry.tag, bio: "仅修改简介", expectedRevision: 3,
      publicConsent: true, keepPhotoRequestId: candidate.currentPhotoRequestId,
    }]]);
  });
}

test("a same-revision rejection clears the stale form and cannot replay a photo", async t => {
  const refresh = t.mock.fn();
  const requests = t.mock.method(globalThis, "fetch", async () => Response.json({ message: "状态变化" }, { status: 409 }));
  const card = entry => h(HallOfFameStatusCardView, { entry, onRefresh: refresh });
  const view = render(card(candidate));
  t.after(() => view.unmount());
  fireEvent.click(view.getByRole("button", { name: "修改待审资料" }));
  fireEvent.click(view.getByRole("checkbox"));
  fireEvent.submit(view.container.querySelector("form"));
  await waitFor(() => assert.equal(refresh.mock.callCount(), 1));
  view.rerender(card({ ...candidate, photoReviewStatus: "rejected", currentPhotoRequestId: undefined }));
  assert.equal(view.getByRole("checkbox").getAttribute("aria-checked"), "false");
  fireEvent.click(view.getByRole("checkbox"));
  fireEvent.submit(view.container.querySelector("form"));
  assert.match(view.container.textContent, /请先上传本人照片/);
  assert.equal(requests.mock.callCount(), 1);
});

test("a failed replacement restores the confirmed preview and clears consent", async t => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ message: "上传失败" }, { status: 400 }));
  const view = render(h(HallOfFameStatusCardView, { entry: candidate, onRefresh() {} }));
  t.after(() => view.unmount());
  fireEvent.click(view.getByRole("button", { name: "修改待审资料" }));
  const checkbox = view.getByRole("checkbox");
  fireEvent.click(checkbox);
  await act(async () => fireEvent.change(view.container.querySelector("#hof-first-photo-input"), {
    target: { files: [new File(["image"], "other.png", { type: "image/png" })] },
  }));
  await view.findByText(/上传失败/);
  assert.equal(checkbox.getAttribute("aria-checked"), "false");
  assert.equal(view.container.querySelector("form img")?.getAttribute("src"), candidate.pendingPortraitPreviewUrl);
  assert.ok(!view.container.querySelector('img[src^="blob:"]'));
});
