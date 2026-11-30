<script lang="ts">
  import { APP_NAME } from "#lib/meta.ts";
  import { resolve } from "$app/paths";
</script>

<section
  class="relative flex min-h-80 flex-1 flex-col items-start justify-center gap-3 overflow-hidden rounded-box bg-base-200 p-5"
>
  <span class="pointer-events-none absolute right-1 bottom-10 rotate-15 text-8xl select-none"
    >🎄</span
  >
  <span class="pointer-events-none absolute right-25 bottom-5 -rotate-10 text-6xl select-none"
    >🎁</span
  >
  <span class="pointer-events-none absolute top-5 left-5 rotate-15 text-6xl select-none">🎉</span>
  <h2 class="text-4xl font-normal">It's Gift Giving Season</h2>
  <p>Organize a Secret Santa with <span class="font-semibold">{APP_NAME}</span></p>
  <div class="flex items-center gap-2">
    <a class="btn btn-accent" href={resolve("/(auth)/register")}>Get Started</a>
    <a class="btn" href={resolve("/(auth)/login")}>Sign In</a>
  </div>
</section>
<section class="mt-5">
  <h2 class="text-2xl">Features</h2>
  <div class="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
    <div class="container-dotted p-4">
      <h3>Restrictions</h3>
      <p class="mt-1 text-base-content/50">Prevent certain matches from happening</p>
    </div>
    <div class="container-dotted p-4">
      <h3>Wishlist</h3>
      <p class="mt-1 text-base-content/50">Curate a list of items you've been eyeing</p>
    </div>
    <div class="container-dotted p-4">
      <h3>Posts</h3>
      <p class="mt-1 text-base-content/50">Chat with others in the group</p>
    </div>
  </div>
</section>
<section class="prose mt-5">
  <h2>What's Secret Santa?</h2>
  <p>
    Everyone in the group is randomly assigned a person to give a gift to and nobody knows who is
    assigned who until the end
  </p>
  <p>
    <span class="font-semibold">{APP_NAME}</span> makes organizing simple, allowing organizers to participate,
    they get (almost) the same permissions non-organizers get
  </p>
  <p>
    Organizers can additionally configure restrictions, which control who is able to match with who
  </p>
</section>
