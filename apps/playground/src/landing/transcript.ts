import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../../../../packages/mcp/src/server.js";

export interface Call {
  tool: string;
  args: Record<string, unknown>;
}
export interface Answer extends Call {
  /** The server's reply, verbatim. */
  text: string;
}

/** Makes the calls against the real MCP server while the page is built. */
export async function record(calls: readonly Call[]): Promise<Answer[]> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "claymo-site", version: "1" });
  await Promise.all([
    createServer({ framework: "astro" }).connect(serverSide),
    client.connect(clientSide),
  ]);
  const answers: Answer[] = [];
  for (const call of calls) {
    const result = await client.callTool({ name: call.tool, arguments: call.args });
    const [content] = result.content as { type: string; text: string }[];
    if (result.isError) throw new Error(`${call.tool} failed: ${content.text}`);
    answers.push({ ...call, text: content.text });
  }
  await client.close();
  return answers;
}
