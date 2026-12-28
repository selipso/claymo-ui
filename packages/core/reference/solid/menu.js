export default {
  Menu: {
    props: {
      onSelect: {
        description:
          "Callback (event: Event, value: string, item: MenuItem) => void after a row is chosen and the menu has closed.",
      },
    },
    required: ["label", "items"],
    content: [],
    events: [
      "onSelect(event, value, item): runs after the menu has closed and focus is back on the button, so a dialog opened here returns focus correctly.",
    ],
    examples: [
      {
        title: "Actions for a document",
        source: `import { createSignal } from "solid-js";
import { Menu } from "@claymo/solid";

export default function Example() {
  const [last, setLast] = createSignal("none");
  return (
    <>
      <Menu
        label="Actions"
        items={[
          { label: "Edit", value: "edit", shortcut: "E" },
          { label: "Duplicate", value: "duplicate" },
          { label: "Share", value: "share" },
          { label: "Delete", value: "delete", destructive: true, divider: true },
        ]}
        onSelect={(_, value) => setLast(value)}
      />
      <p>Last action: <output>{last()}</output></p>
    </>
  );
}
`,
      },
      {
        title: "More button in a card header",
        source: `import { Card, CardHeader, Menu } from "@claymo/solid";

export default function Example() {
  return (
    <Card style={{ "max-width": "360px" }}>
      <CardHeader
        title="Q3 report"
        subheader="Edited yesterday"
        action={
          <Menu
            iconOnly
            label="Q3 report actions"
            align="end"
            items={[
              { label: "Open", href: "#open" },
              { label: "Download", value: "download", description: "PDF, 2.4 MB" },
              { label: "Archive", value: "archive", disabled: true },
            ]}
          />
        }
      />
    </Card>
  );
}
`,
      },
    ],
  },
};
