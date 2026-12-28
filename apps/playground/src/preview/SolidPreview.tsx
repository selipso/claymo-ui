import * as claymo from "@claymo/solid";
import { dynamic, type JSX } from "@solidjs/web";
import { createComponent, createSignal, Errored, onSettled, Show, type Component } from "solid-js";
import { onTree, tell } from "./frame";
import { HANDLER, isComponent, type Content, type UiNode } from "../workbench/node";

const bridge = claymo as unknown as Record<string, Component<Record<string, unknown>>>;

/** Rebuilds the tree on every change: the preview never holds state worth keeping. */
export default function SolidPreview(): JSX.Element {
  const [tree, setTree] = createSignal<UiNode>();
  onSettled(() => onTree((next) => setTree(() => next)));
  return (
    <Show when={tree()} keyed>
      {(node: UiNode) => (
        <Errored
          fallback={(error) => (
            <p role="alert">These props do not work together: {String(error())}</p>
          )}
        >
          {view(node)}
        </Errored>
      )}
    </Show>
  );
}

function view(node: UiNode): JSX.Element {
  const props: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(node.props ?? {}))
    props[name] = value === HANDLER ? () => {} : value;
  if ("open" in props) props.onClose ??= () => tell("closed");
  for (const [name, content] of Object.entries(node.slots ?? {}))
    Object.defineProperty(props, name, { get: () => nodes(content), enumerable: true });
  if (node.children?.length)
    Object.defineProperty(props, "children", {
      get: () => nodes(node.children!),
      enumerable: true,
    });
  const target = isComponent(node.tag)
    ? bridge[node.tag]
    : (dynamic(() => node.tag as "div") as Component<Record<string, unknown>>);
  return createComponent(target, props);
}

function nodes(content: Content): JSX.Element {
  return content.map((child) => (typeof child === "string" ? child : view(child)));
}
