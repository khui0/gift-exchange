<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import AccountDropdownBody from "#lib/components/auth/account-dropdown-body.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { resolve } from "$app/paths";
  import "@fontsource-variable/figtree";
  import dayjs from "dayjs";
  import relativeTime from "dayjs/plugin/relativeTime";
  import TablerPlus from "~icons/tabler/plus";
  import "../app.css";

  dayjs.extend(relativeTime);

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

<div class="mx-auto flex min-h-full w-full max-w-5xl flex-col bg-base-100 p-4">
  <header class="mb-5 flex flex-wrap items-center justify-between gap-5">
    <a class="flex items-center gap-2" href={resolve("/")}>
      <enhanced:img src="#lib/assets/icon.png" alt="{APP_NAME} icon" class="h-6 w-auto" />
      <h1 class="leading-0">{APP_NAME}</h1>
    </a>
    <div class="flex flex-wrap items-center gap-2">
      {#if $session.data === null}
        <a class="btn btn-accent" href={resolve("/(auth)/register")}>Create Account</a>
        <a class="btn" href={resolve("/(auth)/login")}>Sign In</a>
      {:else}
        <div class="dropdown dropdown-end ml-2">
          <div tabindex="0" role="button" class="btn btn-accent">
            <TablerPlus />
            Join Group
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
        <button class="btn"> Create Group </button>
        <!-- Account dropdown -->
        <div class="dropdown dropdown-end ml-2">
          <div tabindex="0" role="button" class="btn btn-ghost">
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
      {/if}
    </div>
  </header>
  {@render children()}
</div>
