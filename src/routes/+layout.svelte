<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import AccountDropdownBody from "#lib/components/auth/account-dropdown-body.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { resolve } from "$app/paths";
  import "@fontsource-variable/figtree";
  import "../app.css";

  let { children } = $props();

  const session = authClient.useSession();
</script>

<svelte:head>
  <title>{APP_NAME}</title>
  <meta name="description" content="General purpose gift exchange matcher ❄️" />

  <meta property="og:title" content={APP_NAME} />
  <meta property="og:description" content="General purpose gift exchange matcher ❄️" />
  <meta property="og:site_name" content={APP_NAME} />
</svelte:head>

<div class="mx-auto flex w-full max-w-5xl flex-col gap-2 rounded-box bg-base-100 p-4">
  <header class="flex items-center justify-between gap-2">
    <a href={resolve("/")}><h1 class="leading-0">{APP_NAME}</h1></a>
    <div>
      <!-- Account dropdown -->
      <div class="dropdown dropdown-end">
        <div tabindex="0" role="button" class="btn m-1">
          {$session.data?.user.name || "Account"}
        </div>
        <div
          tabindex="0"
          role="menu"
          class="dropdown-content card z-1 w-64 bg-base-100 shadow-md card-sm"
        >
          <div class="card-body flex flex-col">
            <AccountDropdownBody />
          </div>
        </div>
      </div>
    </div>
  </header>
  {@render children()}
</div>
