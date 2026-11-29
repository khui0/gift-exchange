<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    align,
    type,
    widthFit,
    noPadding,
    body,
    children,
  }: {
    align?: "start" | "center" | "end";
    type?: "accent" | "ghost";
    widthFit?: boolean;
    noPadding?: boolean;
    body?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<div
  class={{
    "dropdown shrink-0": true,
    "dropdown-start": align === "start",
    "dropdown-center": align === "center",
    "dropdown-end": align === "end",
  }}
>
  <div
    tabindex="0"
    role="button"
    class={{
      btn: true,
      "btn-accent": type === "accent",
      "btn-ghost": type === "ghost",
    }}
  >
    {@render children?.()}
  </div>
  <div
    tabindex="0"
    role="menu"
    class={{
      "dropdown-content card z-50  border bg-base-100 shadow-md card-sm": true,
      "w-64": !widthFit,
      "w-fit": widthFit,
    }}
  >
    <div
      class={{
        "card-body flex flex-col": true,
        "p-3": !noPadding,
        "p-0": noPadding,
      }}
    >
      {@render body?.()}
    </div>
  </div>
</div>
