import { actionIconAttrs } from "@claymo/core/actions";
import { attachMenu } from "@claymo/core/behavior/menu";
import {
  menuDefaults,
  menuIcons,
  menuItemValue,
  type MenuItem,
  type MenuOptions,
} from "@claymo/core/menu";
import type { JSX } from "@solidjs/web";
import { createEffect, Show, untrack } from "solid-js";
import { Button, IconButton } from "./actions.js";
import { omit } from "./shared.js";

export type { MenuItem } from "@claymo/core/menu";

export type MenuProps = Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  keyof MenuOptions | "onSelect" | "children"
> &
  MenuOptions & {
    /** Called with the chosen item's value and the item itself. */
    onSelect?: (event: Event, value: string, item: MenuItem) => void;
  };

/** A button that opens a list of actions. */
export function Menu(props: MenuProps) {
  const rest = omit(props, [
    "label",
    "items",
    "iconOnly",
    "align",
    "variant",
    "color",
    "size",
    "disabled",
    "onSelect",
    "class",
    "ref",
  ]);
  let root!: HTMLDivElement;
  const capture = (element: HTMLDivElement) => {
    root = element;
  };
  // `iconOnly` renders another button, which needs its own controller.
  createEffect(
    () => !!props.iconOnly,
    () =>
      attachMenu(root.querySelector<HTMLElement>(".clay-menu__trigger")!, {
        items: () => untrack(() => props.items),
        align: () => untrack(() => props.align ?? menuDefaults.align),
        select: (event, item) => props.onSelect?.(event, menuItemValue(item), item),
      }),
  );

  return (
    <div {...rest} ref={[capture, props.ref]} class={["clay-menu-root", props.class]}>
      <Show
        when={props.iconOnly}
        fallback={
          <Button
            class="clay-menu__trigger"
            icon={false}
            variant={props.variant ?? menuDefaults.variant}
            color={props.color ?? menuDefaults.color}
            size={props.size ?? menuDefaults.size}
            disabled={props.disabled}
            endIcon={
              <svg
                {...actionIconAttrs}
                class="clay-menu__chevron"
                stroke-width="3"
                width="16"
                height="16"
              >
                <path d={menuIcons.chevron} />
              </svg>
            }
          >
            {props.label}
          </Button>
        }
      >
        <IconButton
          class="clay-menu__trigger"
          aria-label={props.label}
          color={props.color}
          size={props.size ?? menuDefaults.size}
          disabled={props.disabled}
        >
          <svg {...actionIconAttrs} stroke-width="3" width="20" height="20">
            <path d={menuIcons.more} />
          </svg>
        </IconButton>
      </Show>
    </div>
  );
}
