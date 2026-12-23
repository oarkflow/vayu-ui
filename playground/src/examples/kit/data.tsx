import { useState, Pagination, DataTable, VirtualList, Drawer, DrawerTrigger, DrawerContent, DrawerTitle, DrawerClose, Button } from "vayu";
import { Demo } from "../ui/shared";

const PEOPLE = Array.from({ length: 47 }, (_, i) => ({
  id: i + 1,
  name: ["Ada", "Grace", "Linus", "Margaret", "Dennis", "Barbara", "Ken", "Radia"][i % 8] + " " + (i + 1),
  role: ["Engineer", "Designer", "Manager", "Analyst"][i % 4],
  score: (i * 37) % 100,
}));
const ROWS = Array.from({ length: 20000 }, (_, i) => `Row ${i + 1}`);
const WORDS = "virtual lists measure rows that wrap onto several lines".split(" ");
const POSTS = Array.from({ length: 5000 }, (_, i) => ({
  id: i + 1,
  text: `Post ${i + 1}: ` + Array.from({ length: 3 + ((i * 7) % 29) }, (_, k) => WORDS[(i + k) % WORDS.length]).join(" "),
}));

export function DataKit() {
  const [page, setPage] = useState(1);
  return (
    <div class="grid gap-8 md:grid-cols-2">
      <Demo title="DataTable" note="Click a header to sort (ascending, descending, none); built-in pagination. Row DOM is reused when sorting.">
        <DataTable
          caption="People" rows={PEOPLE} getRowKey={(row: any) => row.id} pageSize={5}
          columns={[
            { key: "name", header: "Name", sortable: true },
            { key: "role", header: "Role", sortable: true },
            { key: "score", header: "Score", sortable: true, align: "end" },
          ]}
        />
      </Demo>
      <div class="space-y-8">
        <Demo title="Pagination" note="Constant-width page list with ellipses; controlled here.">
          <div class="space-y-2">
            <Pagination page={page} pageCount={30} onPageChange={setPage} />
            <p class="text-xs opacity-70">Page {page}</p>
          </div>
        </Demo>
        <Demo title="VirtualList" note="20,000 rows, about 15 in the DOM.">
          <VirtualList items={ROWS} itemHeight={32} height={160} label="Long list">
            {(row: string) => <span>{row}</span>}
          </VirtualList>
        </Demo>
        <Demo title="VirtualList, unknown heights" note="5,000 posts of different lengths: rows are measured, scrolling stays put when heights change.">
          <VirtualList items={POSTS} estimatedItemHeight={48} height={200} label="Posts">
            {(post: (typeof POSTS)[number]) => <p class="py-2 text-sm">{post.text}</p>}
          </VirtualList>
        </Demo>
        <Demo title="Drawer" note="A dialog that slides in from an edge.">
          <Drawer>
            {() => [
              <DrawerTrigger>Open drawer</DrawerTrigger>,
              <DrawerContent side="right">
                {() => [
                  <DrawerTitle>Filters</DrawerTitle>,
                  <p class="my-3 text-sm opacity-70">Focus is trapped here and Escape closes it.</p>,
                  <DrawerClose>Done</DrawerClose>,
                ]}
              </DrawerContent>,
            ]}
          </Drawer>
        </Demo>
      </div>
    </div>
  );
}
