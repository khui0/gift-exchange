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
      code: "1",
      name: "Ningning and friends",
      description: "You can Count On Me",
      pattern: 4,
      createdAgo: { days: 5 },
      updatedAgo: { hours: 2, minutes: 41 },
      owner: "ningning",
      members: {
        karina: {
          wishlist: [{ name: "Tea set", notes: "I loveee green tea" }],
        },
        giselle: {
          wishlist: [{ name: "An electric guitar", notes: "Surprise me!" }],
        },
        winter: {
          wishlist: [{ name: "Chocolates", notes: "Any kind :)" }],
        },
        ningning: {
          wishlist: [{ name: "AirPods Pro 3", notes: "I need a new pair" }],
        },
      },
      posts: [
        {
          author: "ningning",
          message: "Make sure you add to your wishlist! We'll meet at my place next week",
          pinned: true,
          createdAgo: { days: 1, hours: 2 },
        },
        {
          author: "winter",
          message: "Giselle are you also bringing the ketchup?",
          createdAgo: { minutes: 17 },
        },
        {
          author: "giselle",
          message: "Can't wait! I'll bring the lemonade",
          createdAgo: { minutes: 30 },
        },
        {
          author: "karina",
          message: "Looking forward to this! Hope there's not too much drama",
          createdAgo: { hours: 5 },
        },
      ],
    },
    {
      code: "2",
      name: "Party night",
      description: "Live My Life on repeat",
      pattern: 3,
      createdAgo: { days: 12 },
      updatedAgo: { minutes: 50 },
      owner: "karina",
      recipient: "winter",
      members: {
        karina: {},
        giselle: {},
        winter: {
          message: "Snacks would be appreciated too!",
          wishlist: [{ name: "One gallon of milk", notes: "Whole pls" }],
        },
        ningning: {},
      },
      posts: [
        {
          author: "karina",
          message: "Matches are ready! Keep your results a secret!",
          pinned: true,
          createdAgo: { minutes: 10 },
        },
        {
          author: "karina",
          message: "This is happening Saturday!!",
          pinned: true,
          createdAgo: { days: 3 },
        },
        {
          author: "winter",
          message: "Let's saddle up for this!",
          createdAgo: { hours: 4 },
        },
        {
          author: "giselle",
          message: "Sounds like a lot of dopamine..",
          createdAgo: { hours: 9 },
        },
        {
          author: "ningning",
          message: "We can do karaoke so we aren't bored!",
          createdAgo: { hours: 10 },
        },
      ],
    },
  ],
} satisfies DemoContent;

export function createDemoData(now = new Date()) {
  return buildDemoData(content, now);
}
