<script lang="ts">
  import { authClient } from "#lib/auth-client.js";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import TablerCircleCheckFilled from "~icons/tabler/circle-check-filled";
  import TablerExclamationCircleFilled from "~icons/tabler/exclamation-circle-filled";

  const FormState = {
    Idle: 0,
    Loading: 1,
    Success: 2,
    Error: 3,
  };

  type FormState = (typeof FormState)[keyof typeof FormState];

  let email: string = $state("");
  let password: string = $state("");
  let name: string = $state("");
  let image: string = $state("");

  let formState = $state(FormState.Idle);
  let errorMessage = $state("");

  async function register() {
    const code = new URLSearchParams(window.location.search).get("code");

    await authClient.signUp.email(
      {
        email,
        password,
        name,
        image,
        callbackURL: code ? `/g/${code}` : "/",
      },
      {
        onRequest: () => {
          formState = FormState.Loading;
        },
        onSuccess: () => {
          formState = FormState.Success;
        },
        onError: (ctx) => {
          formState = FormState.Error;
          errorMessage = ctx.error.message;
        },
      },
    );
  }
</script>

<h1 class="mb-2 text-2xl font-semibold">Create an account</h1>
<label class="mt-3 flex w-full flex-col gap-1">
  <span class="mb-1 font-semibold">Display Name</span>
  <input type="text" placeholder="Your name" class="input w-full" bind:value={name} />
  <p class="text-sm text-base-content/50">
    What do you want to be called? This will be visible to anyone in groups you join
  </p>
</label>
<label class="mt-3 flex w-full flex-col gap-1">
  <span class="mb-1 font-semibold">Email</span>
  <input
    type="email"
    name="email"
    autocomplete="email"
    required
    placeholder="Email"
    class="input w-full"
    bind:value={email}
  />
  <p class="text-sm text-base-content/50">
    This will be used to sign into your account. We will never send you marketing emails or spam
  </p>
</label>
<label class="mt-3 flex w-full flex-col gap-1">
  <span class="mb-1 font-semibold">Password</span>
  <input
    type="password"
    name="password"
    autocomplete="new-password"
    required
    placeholder="Password"
    class="input w-full"
    bind:value={password}
  />
  <p class="text-sm text-base-content/50">Must be at least 8 characters long</p>
</label>
{#if formState !== FormState.Idle}
  <p class="self-stretch text-sm font-medium text-base-content/80">
    {#if formState === FormState.Error}
      <span class="text-lg text-error">
        <TablerExclamationCircleFilled class="inline h-[1.2em] w-[1.2em] align-middle" />
      </span>
      {errorMessage}
    {:else if formState === FormState.Success}
      <span class="text-lg text-success">
        <TablerCircleCheckFilled class="inline h-[1.2em] w-[1.2em] align-middle" />
      </span>
      Check your inbox to verify your email
    {/if}
  </p>
{/if}
<div class="mt-4 flex flex-col gap-1 self-stretch text-center">
  <button class="btn btn-accent" onclick={register}>
    {#if formState === FormState.Loading}
      <span class="loading loading-sm loading-spinner"></span>
    {:else}
      Submit
    {/if}
  </button>
  <button
    class="btn btn-ghost"
    onclick={() => {
      goto(resolve("/(auth)/sign-in"), { replace: true });
    }}
  >
    Already have an account?
  </button>
</div>
