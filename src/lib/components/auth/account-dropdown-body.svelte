<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import TablerLogout from "~icons/tabler/logout";
  import ThemeSelector from "../theme/theme-selector.svelte";
  import Truncate from "../ui/truncate.svelte";

  const session = authClient.useSession();
</script>

<div class="flex w-full flex-col gap-2">
  {#if $session.data !== null}
    <div>
      <p class="text-xl font-semibold">
        <Truncate value={$session.data.user.name} />
      </p>
      <p class="text-base-content/50">{$session.data.user.email}</p>
    </div>
    <div class="flex flex-wrap items-center gap-2">
      <ThemeSelector />
    </div>
    <a href={resolve("/account")} class="btn">Manage Account</a>
    <button
      aria-label="Sign out"
      class="btn"
      onclick={async () => {
        await authClient.signOut();
        goto(resolve("/"));
      }}
    >
      <TablerLogout />Sign Out
    </button>
  {/if}
</div>
