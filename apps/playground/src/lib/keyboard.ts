/** What each key does, for components that take the keyboard. Checked against core/src/behavior. */
export const keyboard: Record<string, [keys: string, action: string][]> = {
  Accordion: [["Enter or Space", "Opens or closes the panel while the summary has focus."]],
  Autocomplete: [
    ["Down, Up", "Opens the list and moves through the options."],
    ["Enter", "Chooses the highlighted option."],
    ["Escape", "Closes the list and keeps the value."],
    ["Backspace", "With multiple, removes the last tag when the field is empty."],
  ],
  Button: [["Enter or Space", "Activates it. A button with href is a link and takes Enter only."]],
  Checkbox: [["Space", "Checks or unchecks it."]],
  Chip: [
    ["Enter or Space", "Runs the action, or removes the chip when its remove button has focus."],
  ],
  DataTable: [
    ["Enter or Space", "On a column heading, changes the sort. On a row name, opens the row."],
    ["Space", "On a checkbox, selects the row."],
    ["Arrow keys", "Scroll the table when its region has focus."],
  ],
  Dialog: [
    ["Tab", "Moves through the dialog without leaving it."],
    ["Escape", "Asks to close. Focus returns to the control that opened it."],
  ],
  Drawer: [
    ["Tab", "In a temporary drawer, moves through it without leaving."],
    ["Escape", "Asks a temporary drawer to close and returns focus."],
  ],
  IconButton: [["Enter or Space", "Activates it."]],
  ListItemButton: [
    ["Enter or Space", "Activates it. With href it is a link and takes Enter only."],
  ],
  Menu: [
    [
      "Enter, Space or Down",
      "On the button, opens the menu at its first row. Up opens it at the last.",
    ],
    ["Down, Up", "Move through the rows and wrap around."],
    ["Home, End", "Go to the first or last row."],
    ["Escape", "Closes the menu and returns focus to the button."],
  ],
  SlotPicker: [
    ["Tab", "Moves to the times, then past them."],
    ["Arrow keys", "Move to and select the next or previous time."],
  ],
  Radio: [["Arrow keys", "Move to and select the next radio with the same name."]],
  RadioGroup: [
    ["Tab", "Moves to the selected radio, then out of the group."],
    ["Arrow keys", "Move to and select the next or previous radio."],
  ],
  Slider: [
    ["Arrow keys", "Change the value by one step."],
    ["Page Up, Page Down", "Change the value by a larger amount."],
    ["Home, End", "Go to the lowest or highest value."],
  ],
  Switch: [["Space", "Turns it on or off."]],
  Table: [["Arrow keys", "Scroll the table when its region has focus."]],
  Tabs: [
    [
      "Left, Right",
      "Move to and select the next or previous tab. Reversed in right-to-left pages.",
    ],
    ["Home, End", "Go to the first or last tab."],
    ["Tab", "Moves from the selected tab into its panel."],
  ],
  TextField: [
    ["Down, Up", "With select, opens the list and moves through the options."],
    ["Letters", "With select, jump to the option that starts with them."],
    ["Enter", "With select, chooses the highlighted option."],
    ["Escape", "With select, closes the list without changing the value."],
  ],
  Tooltip: [
    ["Tab", "Moving focus to the trigger shows the tooltip."],
    ["Escape", "Hides the tooltip and leaves focus on the trigger."],
  ],
};
const grid: [string, string][] = [
  ["Arrow keys", "Move by a day or a week. Left and right follow the reading direction."],
  ["Home, End", "Go to the first or last day of the week."],
  ["Page Up, Page Down", "Go to the previous or next month. With Shift, the year."],
  ["Enter or Space", "Chooses the day."],
];
keyboard.Calendar = grid;
keyboard.EventCalendar = grid;
keyboard.DatePicker = [
  ["Down", "In the field, opens the calendar and moves into it."],
  ["Enter", "In the field, reads the typed date."],
  ...grid,
  ["Escape", "Closes the calendar and returns to the field."],
];
keyboard.Tab = keyboard.Tabs;
