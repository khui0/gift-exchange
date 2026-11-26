<script lang="ts">
  import { APP_NAME } from "#lib/meta.js";
  import "@fontsource-variable/figtree";
  import "../app.css";

  let { children } = $props();
</script>

<svelte:head>
  <title>{APP_NAME}</title>
  <meta name="description" content="General purpose gift exchange matcher ❄️" />

  <meta property="og:title" content={APP_NAME} />
  <meta property="og:description" content="General purpose gift exchange matcher ❄️" />
  <meta property="og:site_name" content={APP_NAME} />
</svelte:head>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-2 rounded-box bg-base-100 p-4">
  {@render children()}
</div>
