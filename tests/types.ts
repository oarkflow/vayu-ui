import { createQuery, createSignal, computed, useMemo, useNavigate, useSearchParams } from "vayu";

const [count, setCount] = createSignal(1);
setCount(previous => previous + 1);
const derived = computed(() => count() * 2);
const _total: number = useMemo(derived).peek();
// @ts-expect-error derived values cannot be written
derived.set(2);
// @ts-expect-error setters must preserve the original type
setCount("1");

const query = createQuery(["users"], async ({ signal }) => {
  signal.throwIfAborted();
  return [{ name: "Ada" }];
});
const _name: string | undefined = query.data()?.[0].name;
const [_params, update] = useSearchParams();
update({ page: "2" });
useNavigate()("/dashboard");

import { FiSearch } from "vayu/icons/fi";
import { Icon, type IconType } from "vayu/icons";
import { loadIcon, type IconPack } from "vayu/icons/catalog";

const icon: IconType = FiSearch;
Icon({ icon, size: count, strokeWidth: 2, title: "Search", onClick: event => event.preventDefault() });
const pack: IconPack = "fa6";
const _result: Promise<IconType> = loadIcon(pack, "FaGithub");
// @ts-expect-error sizes are SVG lengths
FiSearch({ size: false });

import { serverFn } from "vayu/data";
import { createRequestHandler, defineServerFn } from "vayu/server";
import { createRouter } from "vayu/router";
defineServerFn<[id: string], number>("user.lookup", id => id.length);
const lookupUser = serverFn<[id: string], number>("user.lookup", { credentials: "same-origin" });
const _lookupResult: Promise<number> = lookupUser("42");
// @ts-expect-error server function argument types are preserved
lookupUser(42);
createRouter({ mode: "memory", routes: [{
  path: "/users/:id",
  loader: ({ params, query, signal }) => {
    signal.throwIfAborted();
    return `${params.id}:${query.page ?? "1"}`;
  },
}] });
// @ts-expect-error router mode is a closed set
createRouter({ mode: "filesystem" });
createRequestHandler({
  render: (url, request, { nonce }) => `${url.pathname}:${request.method}:${nonce ?? ""}`,
  maxBodyBytes: 64_000,
  allowedOrigins: ["https://example.test"],
});
// @ts-expect-error request body limits must be numeric
createRequestHandler({ maxBodyBytes: "large" });
