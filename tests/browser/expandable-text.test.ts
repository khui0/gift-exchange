import { expect, test } from "vitest";
import { render } from "vitest-browser-svelte";
import ExpandableText from "#lib/components/ui/expandable-text.svelte";
import Truncate from "#lib/components/ui/truncate.svelte";

const longPost = Array.from({ length: 40 }, (_, index) => `Line ${index + 1}`).join("\n");

test("text expands, remains expanded while resizing and editing, and resets scroll on collapse", async () => {
  const screen = await render(ExpandableText, { value: longPost });
  await screen.getByRole("button", { name: "Read more" }).click();
  const paragraph = screen.getByText(longPost).element();
  paragraph.scrollTop = 120;
  window.dispatchEvent(new Event("resize"));
  await expect.element(screen.getByRole("button", { name: "Show less" })).toBeVisible();
  expect(paragraph.scrollTop).toBe(120);
  await screen.rerender({ value: longPost + "\nAn edited line" });
  await expect.element(screen.getByRole("button", { name: "Show less" })).toBeVisible();
  expect(paragraph.scrollTop).toBe(120);
  await screen.getByRole("button", { name: "Show less" }).click();
  await expect.element(screen.getByRole("button", { name: "Read more" })).toBeVisible();
  expect(paragraph.scrollTop).toBe(0);
});

test("text measures newly visible content and removes expansion controls when content fits", async () => {
  const screen = await render(ExpandableText, { value: "Short post" });
  await expect.element(screen.getByRole("button", { name: "Read more" })).not.toBeInTheDocument();
  screen.container.hidden = true;
  await screen.rerender({ value: longPost });
  screen.container.hidden = false;
  await expect.element(screen.getByRole("button", { name: "Read more" })).toBeVisible();
  await screen.rerender({ value: "Short again" });
  await expect.element(screen.getByRole("button", { name: "Read more" })).not.toBeInTheDocument();
  await expect.element(screen.getByText("Short again")).toBeVisible();
});

test.each([
  ["123456789012345", "123456789012345"],
  ["1234567890123456", "1234567890123456"],
  ["12345678901234567", "123456789012345…"],
])("truncation displays the expected boundary result for %s", async (value, expected) => {
  const screen = await render(Truncate, { value });
  await expect.element(screen.getByText(expected, { exact: true })).toBeVisible();
});
