import { buildDemoData, type DemoContent } from "./build.ts";

// Reference people by their keys below; display names only need editing once.
// Setting a recipient marks a group as matched. IDs and page flags are generated.
// Offsets are before the current visit, e.g. { days: 2, hours: 3, minutes: 15 }.
const content = {
  updatedAgo: { days: 1 },
  people: {
    demo: "Demo",
    karina: "Karina",
    giselle: "Giselle",
    winter: "Winter",
    ningning: "Ningning",
  },
  viewer: "demo",
  groups: [
    {
      code: "01",
      name: "Winter with friends",
      description:
        "Our annual gift exchange. Keep gifts around $25 and bring them to our December dinner.",
      pattern: 1,
      createdAgo: { days: 11 },
      owner: "demo",
      members: {
        demo: {
          message: "I love drawing, cozy evenings, and anything handmade.",
          wishlist: [
            { name: "A new sketchbook", notes: "Something with thick paper for watercolors." },
          ],
        },
        karina: {
          wishlist: [
            { name: "Coffee beans", notes: "I enjoy trying local roasters. Whole beans, please!" },
          ],
        },
        giselle: {
          wishlist: [{ name: "A good mystery novel", notes: "Secondhand books welcome." }],
        },
        winter: {},
        ningning: {},
      },
      posts: [
        {
          author: "demo",
          message:
            "Welcome! Add a few ideas to your wishlist before we pick matches. Our budget is $25.",
          pinned: true,
        },
        { author: "karina", message: "Looking forward to this! I'll bring cookies to dinner." },
      ],
      exclusions: [["demo", "karina"]],
    },
    {
      code: "02",
      name: "Book club gift swap",
      description:
        "A little something for your reading companion. Bring your wrapped gift to our next meetup.",
      pattern: 3,
      createdAgo: { days: 21 },
      owner: "giselle",
      recipient: "karina",
      members: {
        demo: {
          message: "I'd love something for my reading corner.",
          wishlist: [
            { name: "A reading journal", notes: "A place to keep track of this year's favorites." },
          ],
        },
        karina: {
          message: "Tea and a good book make my perfect evening.",
          wishlist: [
            { name: "Loose leaf tea", notes: "Anything caffeine free for evening reading." },
          ],
        },
        giselle: {},
        winter: {
          wishlist: [{ name: "A bookmark", notes: "Handmade would be lovely." }],
        },
        ningning: {},
      },
      posts: [
        {
          author: "giselle",
          message: "Matches are ready! Keep your recipient a secret until our meetup.",
          pinned: true,
        },
        { author: "demo", message: "My wishlist is up. Can't wait to see everyone!" },
      ],
    },
  ],
} satisfies DemoContent;

export function createDemoData(now = new Date()) {
  return buildDemoData(content, now);
}
