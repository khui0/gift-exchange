<script lang="ts">
  import { APP_NAME } from "#lib/meta.js";
  import {
    Body,
    Button,
    Container,
    Head,
    Html,
    Link,
    Preview,
    Section,
    Text,
  } from "@better-svelte-email/components";

  let {
    name = APP_NAME + " user",
    url,
  }: {
    name: string;
    url: string;
  } = $props();
</script>

<Html>
  <Head />
  <Body class="text-content font-sans text-base">
    <Preview preview="Confirm {APP_NAME} account deletion" />
    <Container class="mx-auto max-w-lg p-8">
      <Section>
        <Text>Hi {name},</Text>
        <Text>
          An account deletion was requested for your {APP_NAME} account. If this was you, click the button
          below to delete your account
        </Text>
        <Button pX={16} pY={8} class="btn bg-error text-error-content" href={url}>
          Delete Account
        </Button>
        <Text>If the button didn't work, copy and paste this link into your browser</Text>
        <Link href={url} class="break-all">{url}</Link>
        <Text>
          If you didn't request an account deletion, sign in and change your password immediately.
        </Text>
        <Text>Do not share this email with anyone.</Text>
      </Section>
    </Container>
  </Body>
</Html>
