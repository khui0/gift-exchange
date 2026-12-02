<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import AccountDropdownBody from "#lib/components/auth/account-dropdown-body.svelte";
  import JoinDropdownBody from "#lib/components/group/join-dropdown-body.svelte";
  import ThemeSelector from "#lib/components/theme/theme-selector.svelte";
  import Dropdown from "#lib/components/ui/dropdown.svelte";
  import Truncate from "#lib/components/ui/truncate.svelte";
  import { APP_NAME } from "#lib/meta.js";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import "@fontsource-variable/figtree";
  import dayjs from "dayjs";
  import localizedFormat from "dayjs/plugin/localizedFormat";
  import relativeTime from "dayjs/plugin/relativeTime";
  import GithubIcon from "~icons/simple-icons/github";
  import TablerPlus from "~icons/tabler/plus";
  import "../app.css";

  dayjs.extend(relativeTime);
  dayjs.extend(localizedFormat);

  let { children } = $props();

  const session = authClient.useSession();

  const demo = $derived(page.route.id?.startsWith("/demo") ?? false);
  const demoViewerName = $derived(page.data.demoViewer?.name ?? "Demo");
</script>

<svelte:head>
  <title>{APP_NAME}</title>
  <meta name="description" content="Organize Secret Santa and other gift exchange events" />

  <meta property="og:title" content={APP_NAME} />
  <meta property="og:description" content="Organize Secret Santa and other gift exchange events" />
  <meta property="og:site_name" content={APP_NAME} />
</svelte:head>

<div class="mx-auto flex min-h-full w-full max-w-5xl flex-col bg-base-100 p-4">
  <header class="mb-5 flex flex-wrap items-center justify-between gap-5">
    <a class="flex items-center gap-2" href={demo ? resolve("/demo") : resolve("/")}>
      <enhanced:img src="#lib/assets/icon.png" alt="{APP_NAME} icon" class="h-6 w-auto" />
      <h1 class="leading-7.5 max-sm:hidden">{APP_NAME}</h1>
    </a>
    <div class="flex items-center gap-2">
      {#if demo}
        <a class="btn btn-accent" href={resolve("/(auth)/register")}>
          <TablerPlus />
          Join Group
        </a>
        <a class="btn" href={resolve("/(auth)/register")}>Create Group</a>
        <Dropdown align="end" type="ghost">
          {demoViewerName}
          {#snippet body()}
            <div class="flex w-full flex-col gap-2">
              <div>
                <p class="text-xl font-semibold">{demoViewerName}</p>
                <p class="text-base-content/50">me@kennyhui.dev</p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <ThemeSelector />
              </div>
              <a class="btn" href={resolve("/(auth)/login")}>Sign In</a>
              <a class="btn" href={resolve("/")}>Exit Demo</a>
            </div>
          {/snippet}
        </Dropdown>
      {:else if $session.data === null}
        <a class="btn btn-accent" href={resolve("/(auth)/register")}>Create Account</a>
        <a class="btn" href={resolve("/(auth)/login")}>Sign In</a>
        <a
          class="btn btn-square"
          href="https://github.com/khui0/gift-exchange"
          target="_blank"
          rel="external noopener noreferrer"
          aria-label="GitHub"><GithubIcon /></a
        >
      {:else}
        <Dropdown align="start" type="accent">
          <TablerPlus />
          Join Group
          {#snippet body()}
            <JoinDropdownBody />
          {/snippet}
        </Dropdown>
        <a class="btn" href={resolve("/create")}>Create Group</a>
        <!-- Account dropdown -->
        <Dropdown align="end" type="ghost">
          <Truncate value={$session.data?.user.name || "Account"} />
          {#snippet body()}
            <AccountDropdownBody />
          {/snippet}
        </Dropdown>
      {/if}
    </div>
  </header>
  <main class="flex flex-1 flex-col">
    {#if page.route.id !== "/(auth)/reset-password" && ["TOKEN_EXPIRED", "INVALID_TOKEN"].includes(page.url.searchParams.get("error") ?? "")}
      <div role="alert" class="mb-4 alert alert-error">
        This account link is invalid or has expired. Please request a new email.
      </div>
    {/if}
    {@render children()}
  </main>
  <footer
    class="mt-10 flex flex-wrap items-center justify-center gap-x-2 py-3 text-sm text-base-content/50"
  >
    <a class="font-semibold" href="http://kennyhui.dev" target="_blank" rel="noopener noreferrer">
      kennyhui.dev
    </a>
    &bullet;
    <a href={resolve("/privacy")}>Privacy Policy</a>
    &bullet;
    <p>
      Need help? <a class="font-semibold" href="mailto:support@kennyhui.dev">support@kennyhui.dev</a
      >
    </p>
  </footer>
</div>
