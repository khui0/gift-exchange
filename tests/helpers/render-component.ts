import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compile } from "svelte/compiler";
export { render } from "svelte/server";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime.js";

dayjs.extend(relativeTime);

export function componentURL(url: URL): string {
  const source = readFileSync(url, "utf8");
  const result = compile(source, { generate: "server", filename: fileURLToPath(url) });
  const code = result.js.code.replace(
    /from (['"])([^'"]+)\1/g,
    (_, _quote: string, specifier: string) => {
      let dependency: string;
      if (specifier.startsWith("~icons/")) {
        dependency = "data:text/javascript,export default function() {}";
      } else if (specifier === "$app/navigation") {
        dependency = "data:text/javascript,export async function refreshAll() {}";
      } else if (specifier === "./group-actions") {
        dependency = "data:text/javascript,export async function requestGroupAction() {}";
      } else {
        const resolved = specifier.startsWith(".")
          ? new URL(specifier, url).href
          : import.meta.resolve(specifier);
        dependency = resolved.endsWith(".svelte") ? componentURL(new URL(resolved)) : resolved;
      }
      return `from ${JSON.stringify(dependency)}`;
    },
  );
  return `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
}
