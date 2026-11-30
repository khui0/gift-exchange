import type { Post } from "#lib/types.ts";
import { SvelteDate, SvelteSet, SvelteURLSearchParams } from "svelte/reactivity";

type PostJson = Omit<Post, "createdAt" | "updatedAt"> & {
  createdAt: string;
  updatedAt: string;
};

export function postFromJson(post: PostJson): Post {
  return {
    ...post,
    createdAt: new SvelteDate(post.createdAt),
    updatedAt: new SvelteDate(post.updatedAt),
  };
}

export class PostsFeed {
  readonly code: string;
  posts: Post[];
  nextCursor: string | null;
  loading = $state<"more" | "refresh" | null>(null);
  error = $state("");
  private requestId = 0;

  constructor(code: string, page: { posts: Post[]; nextCursor: string | null }) {
    this.code = code;
    this.posts = $state.raw(page.posts);
    this.nextCursor = $state(page.nextCursor);
  }

  loadMore = async () => {
    if (this.loading || this.nextCursor === null) return;
    await this.load(this.nextCursor);
  };

  refresh = async () => {
    if (this.loading === "refresh") return false;
    return this.load(null);
  };

  private async load(cursor: string | null) {
    const requestId = ++this.requestId;
    this.loading = cursor === null ? "refresh" : "more";
    this.error = "";

    try {
      const query = cursor === null ? "" : `?${new SvelteURLSearchParams({ cursor })}`;
      const response = await fetch(`/api/group/${this.code}/post${query}`, { cache: "no-store" });
      const page = await response.json();
      if (requestId !== this.requestId) return false;
      if (!response.ok) throw new Error(page.message || "Unable to load posts");

      const posts: Post[] = page.posts.map(postFromJson);
      if (cursor === null) {
        this.posts = posts;
      } else {
        const ids = new SvelteSet(this.posts.map((post) => post.id));
        this.posts = [
          ...this.posts,
          ...posts.filter((post) => {
            if (ids.has(post.id)) return false;
            ids.add(post.id);
            return true;
          }),
        ];
      }
      this.nextCursor = page.nextCursor;
      return true;
    } catch (error) {
      if (requestId === this.requestId) {
        this.error = error instanceof Error ? error.message : "Unable to load posts";
      }
      return false;
    } finally {
      if (requestId === this.requestId) this.loading = null;
    }
  }

  private cancelPending() {
    this.requestId++;
    this.loading = null;
    this.error = "";
  }

  prepend = (post: Post) => {
    this.cancelPending();
    this.posts = [post, ...this.posts.filter((item) => item.id !== post.id)];
  };

  update = (post: Post) => {
    this.cancelPending();
    this.posts = this.posts.map((item) => (item.id === post.id ? post : item));
  };

  remove = (id: number) => {
    this.cancelPending();
    this.posts = this.posts.filter((post) => post.id !== id);
  };
}
