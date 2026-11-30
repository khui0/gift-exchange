<script lang="ts">
  import { APP_NAME } from "#lib/meta.js";
  import {
    Html,
    Head,
    Body,
    Preview,
    Container,
    Section,
    Text,
    Button,
    Row,
    Link,
  } from "@better-svelte-email/components";

  let {
    name = APP_NAME + " user",
    url,
    newEmail,
  }: {
    name: string;
    url: string;
    newEmail: string;
  } = $props();
</script>

<Html>
  <Head />
  <Body class="text-content font-sans text-base">
    <Preview preview="Confirm {APP_NAME} email change" />
    <Container class="mx-auto max-w-lg p-8">
      <Section>
        <Text>Hi {name},</Text>
        <Text>
          An email change was requested for your {APP_NAME} account to
          <span class="font-semibold">{newEmail || "email"}</span>. If this was you, click the
          button below to confirm the change
        </Text>
        <Row>
          <Button pX={16} pY={8} class="btn" href={url}>Change Email</Button>
        </Row>
        <Text>If the button didn't work, copy and paste this link into your browser</Text>
        <Link href={url} class="break-all">{url}</Link>
        <Text>
          If you didn't request an email change, sign in and change your password immediately.
        </Text>
        <Text>Do not share this email with anyone.</Text>
      </Section>
    </Container>
  </Body>
</Html>
