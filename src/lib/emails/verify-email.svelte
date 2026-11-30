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
  }: {
    name: string;
    url: string;
  } = $props();
</script>

<Html>
  <Head />
  <Body class="text-content font-sans text-base">
    <Preview preview="Verify your {APP_NAME} email address" />
    <Container class="mx-auto max-w-lg p-8">
      <Section>
        <Text>Hi {name},</Text>
        <Text>
          Thank you for signing up for {APP_NAME}. Click the button below to verify your email
        </Text>
        <Row>
          <Button pX={16} pY={8} class="btn" href={url}>Verify Email</Button>
        </Row>
        <Text>If the button didn't work, copy and paste this link into your browser</Text>
        <Link href={url} class="break-all">{url}</Link>
      </Section>
    </Container>
  </Body>
</Html>
