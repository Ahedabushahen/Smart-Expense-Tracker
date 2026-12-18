/** Something the model may pass as an argument. Only these shapes are accepted. */
export type PropertySchema =
  | { type: 'string'; description: string; enum?: readonly string[]; maxLength?: number }
  | { type: 'integer' | 'number'; description: string; minimum?: number; maximum?: number };

/** The small JSON-schema subset the tools use. It is also what the model is told. */
export interface ParameterSchema {
  type: 'object';
  properties: Record<string, PropertySchema>;
  required?: readonly string[];
}

/** Thrown when the model sends arguments a tool cannot accept. The message is safe to show the model. */
export class ToolArgumentError extends Error {}

const defaultMaxLength = 200;

/**
 * Checks what the model sent against the tool's schema and returns it.
 * Wrong types, values out of range, over-long text, and unknown fields are all refused, so a tool can
 * trust what it gets. There is deliberately no way to pass a user id: tools only see the signed-in person.
 */
export function parseArguments(args: unknown, schema: ParameterSchema): Record<string, unknown> {
  const input = args ?? {};

  if (typeof input !== 'object' || Array.isArray(input)) {
    throw new ToolArgumentError('The arguments must be an object.');
  }

  const given = input as Record<string, unknown>;

  for (const key of Object.keys(given)) {
    if (!Object.hasOwn(schema.properties, key)) {
      throw new ToolArgumentError(`Unknown argument "${key.slice(0, 40)}".`);
    }
  }

  for (const key of schema.required ?? []) {
    if (given[key] === undefined || given[key] === null) {
      throw new ToolArgumentError(`The argument "${key}" is required.`);
    }
  }

  const parsed: Record<string, unknown> = {};

  for (const [key, property] of Object.entries(schema.properties)) {
    const value = given[key];
    if (value === undefined || value === null) {
      continue;
    }

    parsed[key] = checkValue(key, value, property);
  }

  return parsed;
}

function checkValue(key: string, value: unknown, property: PropertySchema): unknown {
  if (property.type === 'string') {
    if (typeof value !== 'string') {
      throw new ToolArgumentError(`The argument "${key}" must be text.`);
    }

    if (value.length > (property.maxLength ?? defaultMaxLength)) {
      throw new ToolArgumentError(`The argument "${key}" is too long.`);
    }

    if (property.enum && !property.enum.includes(value)) {
      throw new ToolArgumentError(`The argument "${key}" must be one of: ${property.enum.join(', ')}.`);
    }

    return value;
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ToolArgumentError(`The argument "${key}" must be a number.`);
  }

  if (property.type === 'integer' && !Number.isInteger(value)) {
    throw new ToolArgumentError(`The argument "${key}" must be a whole number.`);
  }

  if (
    (property.minimum !== undefined && value < property.minimum) ||
    (property.maximum !== undefined && value > property.maximum)
  ) {
    throw new ToolArgumentError(
      `The argument "${key}" must be between ${property.minimum ?? '-∞'} and ${property.maximum ?? '∞'}.`,
    );
  }

  return value;
}
