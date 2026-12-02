import { buildDemoData, type DemoContent } from "./build.ts";

const content = {
  people: {
    karina: "Karina",
    giselle: "Giselle",
    winter: "Winter",
    ningning: "Ningning",
  },
  viewer: "ningning",
  groups: [
    {
      code: "01",
      name: "Ningning and friends",
      description: "Let's have dinner next week!",
      pattern: 4,
      createdAgo: { days: 5 },
      updatedAgo: { hours: 2, minutes: 41 },
      owner: "ningning",
      members: {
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
          author: "ningning",
          message: "Make sure you add to your wishlist!",
          pinned: true,
          createdAgo: { days: 1, hours: 2 },
        },
        {
          author: "karina",
          message: "Looking forward to this! Hope there's not too much drama",
          createdAgo: { hours: 5 },
        },
        {
          author: "giselle",
          message: "Can't wait! I'll bring the lemonade",
          createdAgo: { minutes: 30 },
        },
        {
          author: "winter",
          message: "Giselle did you also bring ketchup?",
          createdAgo: { minutes: 17 },
        },
      ],
    },
    {
      code: "02",
      name: "Book club gift swap",
      description:
        "A little something for your reading companion. Bring your wrapped gift to our next meetup.",
      pattern: 3,
      createdAgo: { days: 21 },
      updatedAgo: { minutes: 50 },
      owner: "giselle",
      recipient: "karina",
      members: {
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
          createdAgo: { days: 1 },
        },
        {
          author: "ningning",
          message: "My wishlist is up. Can't wait to see everyone!",
          createdAgo: { days: 1 },
        },
      ],
    },
  ],
} satisfies DemoContent;

export function createDemoData(now = new Date()) {
  return buildDemoData(content, now);
}
