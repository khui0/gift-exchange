<script lang="ts">
  import { authClient } from "#lib/auth-client.ts";
  import ChangeEmail from "#lib/components/auth/change-email.svelte";
  import ChangePassword from "#lib/components/auth/change-password.svelte";
  import ChangeUsername from "#lib/components/auth/change-username.svelte";
  import Confirm from "#lib/components/ui/confirm.svelte";

  let confirm = <Confirm>$state();
</script>

<h2 class="mt-5">Account Details</h2>
<ChangeUsername />
<ChangeEmail />
<h2 class="mt-10">Security</h2>
<ChangePassword />
<h2 class="mt-10">Danger Zone</h2>
<div class="mt-3 flex flex-wrap items-center gap-2">
  <button class="btn btn-error" onclick={confirm.prompt}>Delete Account</button>
</div>

<Confirm
  bind:this={confirm}
  title="Delete account?"
  body="You will be removed from all your groups"
  action="Send Confirmation"
  destructive
  onaccept={async () => {
    await authClient.deleteUser({
      callbackURL: "/goodbye",
    });
  }}
/>
