import { createQuery, createSignal, computed, useMemo, useNavigate, useSearchParams } from "vayu-ui";

const [count, setCount] = createSignal(1);
setCount(previous => previous + 1);
const derived = computed(() => count() * 2);
const total: number = useMemo(derived).peek();
// @ts-expect-error derived values cannot be written
derived.set(2);
// @ts-expect-error setters must preserve the original type
setCount("1");

const query = createQuery(["users"], async ({ signal }) => {
  signal.throwIfAborted();
  return [{ name: "Ada" }];
});
const name: string | undefined = query.data()?.[0].name;
const [params, update] = useSearchParams();
update({ page: "2" });
useNavigate()("/dashboard");

import { FiSearch } from "vayu-ui/icons/fi";
import { Icon, type IconType } from "vayu-ui/icons";
import { loadIcon, type IconPack } from "vayu-ui/icons/catalog";

const icon: IconType = FiSearch;
Icon({ icon, size: count, strokeWidth: 2, title: "Search", onClick: event => event.preventDefault() });
const pack: IconPack = "fa6";
const result: Promise<IconType> = loadIcon(pack, "FaGithub");
// @ts-expect-error sizes are SVG lengths
FiSearch({ size: false });
