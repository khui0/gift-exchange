import { vi } from "vitest";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import localizedFormat from "dayjs/plugin/localizedFormat";
import "../../src/app.css";

dayjs.extend(relativeTime);
dayjs.extend(localizedFormat);

vi.mock("$app/state", () => ({
  page: { url: new URL("https://example.com/login?code=invitation") },
}));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), refreshAll: vi.fn() }));
