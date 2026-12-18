import { ParameterSchema, parseArguments } from './tool-arguments';

/** Anything that can be written as JSON. Tool results must be this, so they can go to the model. */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/** What the model is told about a tool. It has no `run`: the model can only ask for the tool by name. */
export interface ChatToolDefinition {
  name: string;
  /** A plain sentence that tells the model when to use the tool. */
  description: string;
  parameters: ParameterSchema;
}

/**
 * A tool the model can ask the app to run.
 * `run` checks its own arguments and throws a clear error when they are wrong. A tool only reads the
 * signed-in person's data and never returns secrets.
 */
export interface ChatTool extends ChatToolDefinition {
  run(args: unknown): Promise<JsonValue>;
}

export type ToolRunResult = { ok: true; result: JsonValue } | { ok: false; error: string };

/** Builds a tool whose `run` first checks the arguments against its own schema. */
export function defineTool(
  definition: ChatToolDefinition,
  handler: (args: Record<string, unknown>) => Promise<JsonValue>,
): ChatTool {
  return {
    ...definition,
    run: (args) => handler(parseArguments(args, definition.parameters)),
  };
}

/** Holds the tools by name. Running one never throws: a problem becomes an error result for the model. */
export class ChatToolRegistry {
  private readonly tools = new Map<string, ChatTool>();

  constructor(tools: ChatTool[] = []) {
    for (const tool of tools) {
      this.tools.set(tool.name, tool);
    }
  }

  /** The definitions to send to the backend. `run` is not included. */
  definitions(): ChatToolDefinition[] {
    return [...this.tools.values()].map(({ name, description, parameters }) => ({
      name,
      description,
      parameters,
    }));
  }

  async run(name: string, args: unknown): Promise<ToolRunResult> {
    const tool = this.tools.get(name);
    if (!tool) {
      return { ok: false, error: `There is no tool called "${name.slice(0, 60)}".` };
    }

    try {
      return { ok: true, result: await tool.run(args) };
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : 'The tool failed.' };
    }
  }
}
