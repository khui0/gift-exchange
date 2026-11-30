<script lang="ts">
  import { APP_NAME } from "#lib/meta.js";
  import {
    Body,
    Button,
    Container,
    Head,
    Html,
    Preview,
    Row,
    Section,
    Text,
  } from "@better-svelte-email/components";

  let {
    name = APP_NAME + " user",
    groupUrl,
    groupName,
  }: {
    name: string;
    groupUrl: string;
    groupName: string;
  } = $props();
</script>

<Html>
  <Head />
  <Body class="text-content font-sans text-base">
    <Preview preview="There's a surprise in store! Your {APP_NAME} recipient has been chosen" />
    <Container class="mx-auto max-w-lg p-8">
      <Section>
        <Text>Hi {name},</Text>
        <Text>
          Your recipient for <strong class="font-semibold">{groupName}</strong> has been chosen!
        </Text>
        <Text>Find out who you'll be gifting to...</Text>
        <Row>
          <Button pX={16} pY={8} class="btn" href={groupUrl}>View Results</Button>
        </Row>
        <Text>
          If the button didn't work, sign into {APP_NAME} to view your recipient.
        </Text>
      </Section>
    </Container>
  </Body>
</Html>
