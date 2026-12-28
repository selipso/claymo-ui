import type { UiNode } from "./node";

type Props = Record<string, unknown>;

export interface Spec {
  /** Values the controls start with, on top of the reference defaults. */
  initial?: Props;
  /** Starting text for a control that edits the component's own text content. */
  text?: string;
  /** Places the configured component in a small, realistic tree. Default: the component alone. */
  tree?: (target: UiNode, props: Props) => UiNode;
  /** Adapts that tree where Astro's API differs (data mode, ids). */
  astroTree?: (base: UiNode) => UiNode;
  /** Callback props offered as switches, with the prop Astro uses instead. */
  handlers?: Record<string, string>;
  /** Ranges for numbers that cost time or make no sense outside them. */
  bounds?: Record<string, [min: number, max: number]>;
  /** Props left to the props table because they mean nothing in this sample. */
  omit?: string[];
}

const node = (
  tag: string,
  props: Props = {},
  children: UiNode["children"] = [],
  slots?: UiNode["slots"],
): UiNode => ({ tag, props, children, slots });

const p = (text: string) => node("p", {}, [text]);
const withChildren =
  (...children: NonNullable<UiNode["children"]>) =>
  (target: UiNode): UiNode => ({ ...target, children });

const cities = ["Bergen", "Lisbon", "Osaka", "Valparaíso", "Wellington"];
const delivery = [
  { value: "standard", label: "Standard, 3 to 5 days" },
  { value: "express", label: "Express, next day" },
  { value: "pickup", label: "Collect in store" },
];
const pots = [
  { glaze: "Celadon", cone: 10, pieces: 14 },
  { glaze: "Tenmoku", cone: 10, pieces: 9 },
  { glaze: "Majolica", cone: 4, pieces: 22 },
  { glaze: "Shino", cone: 10, pieces: 6 },
];

const tabItems = [
  { value: "profile", label: "Profile", panel: "Name, photo and contact details." },
  { value: "security", label: "Security", panel: "Password and sign-in options." },
];

const events = [
  { id: "glaze", title: "Glaze firing", start: "2027-03-09T09:00", end: "2027-03-09T17:00" },
  { id: "class", title: "Wheel class", start: "2027-03-10T19:00", end: "2027-03-10T21:00" },
  { id: "fair", title: "Spring fair", start: "2027-03-20", end: "2027-03-21" },
];

const people = [
  { id: "ana", name: "Ana", timeZone: "America/New_York", busy: [] },
  { id: "jonas", name: "Jonas", timeZone: "Europe/Berlin", busy: [] },
];

/** A single day is not a valid start value for a range. */
const withoutDayInRange = (target: UiNode, props: Props): UiNode =>
  props.range ? { ...target, props: { ...target.props, defaultValue: undefined } } : target;

const listRow = (target: UiNode) =>
  node("List", { subheader: "Library" }, [
    node("ListItem", {}, [target]),
    node("ListItem", {}, [
      node("ListItemButton", {}, [node("ListItemText", { primary: "Wishlist" })]),
    ]),
  ]);

/** Hand-written samples; a component without one renders alone with its reference defaults. */
export const specs: Record<string, Spec> = {
  Accordion: {
    tree: (target) => ({
      ...target,
      slots: { summary: ["Delivery details"] },
      children: [p("Standard delivery takes three to five business days.")],
    }),
  },
  Alert: { text: "Your changes were saved.", handlers: { onClose: "dismissible" } },
  AppBar: {
    initial: { position: "static" },
    tree: withChildren(
      node("Typography", { variant: "h6", as: "span" }, ["Kiln log"]),
      node("Button", { size: "small", color: "inherit" }, ["Sign in"]),
    ),
  },
  Autocomplete: {
    initial: { label: "City", placeholder: "Type a city" },
    tree: (target) => ({ ...target, props: { ...target.props, options: cities } }),
  },
  Avatar: { initial: { alt: "Mara Lind" }, text: "ML" },
  Badge: {
    initial: { badgeContent: 4 },
    tree: withChildren(node("Button", { variant: "outlined" }, ["Messages"])),
  },
  Button: { text: "Save changes" },
  ButtonGroup: {
    initial: { variant: "outlined" },
    tree: (target) => ({
      ...target,
      props: { ...target.props, "aria-label": "Text alignment" },
      children: ["Left", "Center", "Right"].map((label) => node("Button", {}, [label])),
    }),
  },
  Calendar: { initial: { "aria-label": "Delivery day" }, tree: withoutDayInRange },
  Card: {
    tree: withChildren(
      node("CardHeader", { title: "Glaze firing", subheader: "Kiln 4, cone 10" }),
      node("CardContent", {}, [p("Ready to unload on Thursday morning.")]),
      node("CardActions", {}, [node("Button", { size: "small" }, ["Set a reminder"])]),
    ),
  },
  CardActions: {
    tree: (target) =>
      node("Card", {}, [
        node("CardContent", {}, [p("Send the invitation now?")]),
        {
          ...target,
          children: [
            node("Button", { size: "small" }, ["Send"]),
            node("Button", { size: "small", variant: "text" }, ["Not yet"]),
          ],
        },
      ]),
  },
  CardHeader: {
    initial: { title: "Glaze firing", subheader: "Kiln 4, cone 10" },
    tree: (target) =>
      node("Card", {}, [target, node("CardContent", {}, [p("Ready to unload on Thursday.")])]),
  },
  Checkbox: {
    tree: (target) => node("label", {}, [target, " Email me a receipt"]),
  },
  Chip: { initial: { label: "Stoneware" }, handlers: { onDelete: "deletable" } },
  CircularProgress: {
    initial: { "aria-label": "Uploading photo", variant: "determinate", value: 65, size: 64 },
  },
  DataTable: {
    initial: { label: "Glazes in stock" },
    omit: ["rowHeader", "rowCount", "sortingMode", "filterMode", "paginationMode"],
    tree: (target) => ({ ...target, props: { ...target.props, rows: pots } }),
  },
  DatePicker: { initial: { label: "Due date" }, tree: withoutDayInRange },
  Dialog: {
    initial: { title: "Delete this photo?", open: false },
    tree: (target) => ({
      ...target,
      children: [p("It is removed from every shelf. This cannot be undone.")],
    }),
    astroTree: (target) => ({ ...target, props: { id: "delete-photo", ...target.props } }),
  },
  Divider: {
    tree: (target, props) =>
      props.orientation === "vertical"
        ? node("div", { style: "display: flex; align-items: center; gap: 16px; height: 48px" }, [
            node("span", {}, ["Draft"]),
            target,
            node("span", {}, ["Published"]),
          ])
        : node("div", {}, [p("Order summary"), target, p("Total: 48.00")]),
  },
  Drawer: {
    initial: { "aria-label": "Filters", open: false },
    tree: withChildren(p("Cone, glaze and clay body filters.")),
    astroTree: (target) => ({ ...target, props: { id: "filters", ...target.props } }),
  },
  EventCalendar: {
    initial: { "aria-label": "Studio calendar", defaultDate: "2027-03-10" },
    omit: ["date", "view"],
    tree: (target) => ({ ...target, props: { ...target.props, events } }),
  },
  FormControlLabel: {
    initial: { label: "Hold the temperature" },
    tree: (target) => ({ ...target, slots: { control: [node("Switch")] } }),
  },
  IconButton: { initial: { "aria-label": "Search", icon: "search" } },
  LinearProgress: {
    initial: { "aria-label": "Firing progress", variant: "determinate", value: 40 },
  },
  List: {
    initial: { subheader: "Library" },
    tree: withChildren(
      ...["Reading", "Wishlist", "Finished"].map((primary) =>
        node("ListItem", {}, [node("ListItemButton", {}, [node("ListItemText", { primary })])]),
      ),
    ),
  },
  ListItem: {
    tree: (target) =>
      node("List", { subheader: "Tonight" }, [
        { ...target, children: [node("ListItemText", { primary: "Wheel throwing" })] },
        node("ListItem", {}, [node("ListItemText", { primary: "Glaze chemistry" })]),
      ]),
  },
  ListItemButton: {
    tree: (target) =>
      listRow({ ...target, children: [node("ListItemText", { primary: "Reading" })] }),
  },
  ListItemText: {
    initial: { primary: "Wheel throwing", secondary: "19:00, two places left" },
    tree: (target) => node("List", { subheader: "Tonight" }, [node("ListItem", {}, [target])]),
  },
  Menu: {
    initial: { label: "Actions" },
    tree: (target) => ({
      ...target,
      props: {
        ...target.props,
        items: [
          { label: "Edit", value: "edit", shortcut: "E" },
          { label: "Duplicate", value: "duplicate" },
          { label: "Delete", value: "delete", destructive: true, divider: true },
        ],
      },
    }),
  },
  Paper: { text: "A clay surface for related content." },
  Radio: {
    initial: { value: "express" },
    tree: (target) => node("label", {}, [target, " Express delivery"]),
  },
  RadioGroup: {
    tree: (target) => ({
      ...target,
      props: {
        "aria-label": "Delivery",
        name: "delivery",
        defaultValue: "standard",
        ...target.props,
        options: delivery,
      },
    }),
  },
  Skeleton: { initial: { variant: "rounded", height: 96 } },
  Slider: { initial: { "aria-label": "Temperature", defaultValue: 60 } },
  SlotPicker: {
    initial: { label: "Call with Ana and Jonas", duration: 30 },
    omit: ["defaultValue"],
    bounds: { duration: [5, 480], step: [5, 240], buffer: [0, 240], limit: [1, 100] },
    tree: (target) => ({ ...target, props: { ...target.props, people } }),
  },
  Snackbar: {
    initial: { message: "Photo deleted", open: false },
    omit: ["resumeHideDuration", "disableWindowBlurListener"],
    astroTree: (target) => ({ ...target, props: { id: "photo-deleted", ...target.props } }),
  },
  Switch: { tree: (target) => node("label", {}, [target, " Vent open"]) },
  Tab: {
    initial: { label: "Profile", value: "profile" },
    tree: (target, props) => pairedTabs(props.value, target),
    astroTree: linkedTabs,
  },
  TabPanel: {
    initial: { value: "profile" },
    tree: (target, props) => pairedTabs(props.value, undefined, target),
    astroTree: linkedTabs,
  },
  Table: {
    initial: { label: "Glazes" },
    tree: withChildren(
      node("thead", {}, [
        node("tr", {}, [
          node("th", { scope: "col" }, ["Glaze"]),
          node("th", { scope: "col" }, ["Cone"]),
        ]),
      ]),
      node(
        "tbody",
        {},
        pots
          .slice(0, 3)
          .map(({ glaze, cone }) =>
            node("tr", {}, [node("th", { scope: "row" }, [glaze]), node("td", {}, [String(cone)])]),
          ),
      ),
    ),
  },
  Tabs: {
    initial: { "aria-label": "Account" },
    omit: ["value"],
    tree: (target) => tabs({ defaultValue: "profile", ...target.props }),
    astroTree: ({ props: { defaultValue, ...props } = {} }) => ({
      tag: "Tabs",
      props: {
        ...props,
        value: defaultValue,
        tabs: tabItems.map(({ value, label }) => ({ value, label })),
      },
      slots: Object.fromEntries(tabItems.map(({ value, panel }) => [value, [p(panel)]])),
    }),
  },
  TextField: {
    initial: { label: "Email", type: "email", placeholder: "name@example.com" },
    omit: ["native", "cols", "wrap"],
    tree: (target, props) => {
      const { type, placeholder, rows, multiline, ...rest } = target.props!;
      if (props.select) return { ...target, props: { ...rest, options: delivery } };
      if (multiline) return { ...target, props: { ...rest, multiline, placeholder, rows } };
      return { ...target, props: { ...rest, type, placeholder } };
    },
  },
  Tooltip: {
    initial: { title: "Keeps your current settings" },
    omit: ["open"],
    tree: withChildren(node("Button", { variant: "outlined" }, ["Save"])),
    astroTree: (target) => ({ ...target, props: { id: "save-tip", ...target.props } }),
  },
  Typography: { text: "The kiln reached temperature at noon." },
};

function tabs(props: Props, list?: UiNode[], panels?: UiNode[]): UiNode {
  return {
    tag: "Tabs",
    props: { "aria-label": "Account", defaultValue: "profile", ...props },
    children: list ?? tabItems.map(({ value, label }) => node("Tab", { value, label })),
    slots: {
      panels: panels ?? tabItems.map(({ value, panel }) => node("TabPanel", { value }, [p(panel)])),
    },
  };
}

/** Two tabs and panels where the first pair, one of them being edited, shares the edited value. */
function pairedTabs(edited: unknown, tab?: UiNode, panel?: UiNode): UiNode {
  const [first, second] = tabItems;
  const value = edited ?? first.value;
  const other = value === second.value ? first.value : second.value;
  return tabs(
    { defaultValue: value },
    [
      node("Tab", { label: first.label, ...tab?.props, value }),
      node("Tab", { value: other, label: second.label }),
    ],
    [
      node("TabPanel", { ...panel?.props, value }, [p(first.panel)]),
      node("TabPanel", { value: other }, [p(second.panel)]),
    ],
  );
}

/** Astro's composed tabs: the id links each child, and the server renders the first selection. */
function linkedTabs(base: UiNode): UiNode {
  const link = (child: UiNode | string): UiNode | string =>
    typeof child === "string"
      ? child
      : {
          ...child,
          props: {
            tabsId: "account",
            ...child.props,
            ...(child.props?.value === base.props!.defaultValue ? { selected: true } : {}),
          },
        };
  const { defaultValue, ...props } = base.props!;
  return {
    ...base,
    props: { id: "account", ...props, value: defaultValue },
    children: base.children!.map(link),
    slots: { panels: base.slots!.panels.map(link) },
  };
}

/** The sample tree for one component with the control values applied. */
export function sampleTree(
  name: string,
  props: Props,
  text: string | undefined,
  framework: string,
): UiNode {
  const { tree, astroTree } = specs[name] ?? {};
  const target: UiNode = { tag: name, props, children: text ? [text] : [] };
  const base = tree ? tree(target, props) : target;
  return framework === "astro" && astroTree ? astroTree(base) : base;
}
