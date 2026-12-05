import { UnsupportedSchemaError } from './errors';
import type { FieldNode, FieldType, SchemaTree, SupportedJsonSchema } from './types';

type IdFactory = () => string;

const ROOT_ID = 'root';
const ALLOWED_KEYWORDS = new Set([
  'type',
  'description',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
]);
const SUPPORTED_SCHEMA_TYPES = new Set(['string', 'number', 'integer', 'boolean', 'object', 'array']);
const NULLABLE_TYPES = new Set(['string', 'number', 'integer', 'boolean']);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getIdFactory = (): IdFactory => {
  let nextId = 1;
  return () => `node_${nextId++}`;
};

export function parseSupportedSchema(schema: unknown): SchemaTree {
  const nodes: Record<string, FieldNode> = {};
  const getId = getIdFactory();
  const root = parseSchemaNode({
    id: ROOT_ID,
    name: '',
    schema,
    path: '$',
    required: false,
    nodes,
    getId,
  });

  if (root.type !== 'object') {
    throw new Error('Tool input schema root type must be "object".');
  }

  nodes[ROOT_ID] = root;

  return {
    rootId: ROOT_ID,
    nodes,
  };
}

function parseSchemaNode(input: {
  id: string;
  name: string;
  schema: unknown;
  path: string;
  required: boolean;
  nodes: Record<string, FieldNode>;
  getId: IdFactory;
}): FieldNode {
  const schema = getSchemaRecord(input.schema, input.path);
  assertSupportedKeywords(schema, input.path);

  const { schemaType, nullable } = getSchemaType(schema, input.path);
  if (schema.enum !== undefined) {
    return getEnumNode({
      id: input.id,
      name: input.name,
      schema,
      path: input.path,
      required: input.required,
      nullable,
    });
  }

  if (nullable && !NULLABLE_TYPES.has(schemaType)) {
    throw new Error(`Nullable ${schemaType} schemas are not supported at "${input.path}".`);
  }

  if (schemaType === 'object') {
    return getObjectNode(input, schema);
  }

  if (schemaType === 'array') {
    return getArrayNode(input, schema);
  }

  return {
    id: input.id,
    name: input.name,
    type: schemaType as FieldType,
    description: getDescription(schema),
    required: input.required,
    nullable,
  };
}

function getObjectNode(
  input: {
    id: string;
    name: string;
    path: string;
    required: boolean;
    nodes: Record<string, FieldNode>;
    getId: IdFactory;
  },
  schema: Record<string, unknown>,
): FieldNode {
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== 'boolean') {
    throw new UnsupportedSchemaError('additionalProperties', input.path);
  }

  const properties = schema.properties === undefined
    ? {}
    : getSchemaRecord(schema.properties, getChildPath(input.path, 'properties'));
  const required = getRequiredSet(schema.required, getChildPath(input.path, 'required'));
  const childIds: string[] = [];

  for (const [name, childSchema] of Object.entries(properties)) {
    const childId = input.getId();
    childIds.push(childId);
    input.nodes[childId] = parseSchemaNode({
      id: childId,
      name,
      schema: childSchema,
      path: getChildPath(input.path === '$' ? '' : input.path, name),
      required: required.has(name),
      nodes: input.nodes,
      getId: input.getId,
    });
  }

  for (const requiredName of required) {
    if (!Object.prototype.hasOwnProperty.call(properties, requiredName)) {
      throw new Error(`Required schema field "${requiredName}" is not defined at "${input.path}".`);
    }
  }

  return {
    id: input.id,
    name: input.name,
    type: 'object',
    description: getDescription(schema),
    required: input.required,
    childIds,
    ...(schema.additionalProperties === true && { additionalProperties: true }),
  };
}

function getArrayNode(
  input: {
    id: string;
    name: string;
    path: string;
    required: boolean;
    nodes: Record<string, FieldNode>;
    getId: IdFactory;
  },
  schema: Record<string, unknown>,
): FieldNode {
  if (!Object.prototype.hasOwnProperty.call(schema, 'items')) {
    throw new Error(`Array schema at "${input.path}" must define items.`);
  }

  const itemId = input.getId();
  input.nodes[itemId] = parseSchemaNode({
    id: itemId,
    name: '',
    schema: schema.items,
    path: getChildPath(input.path, 'items'),
    required: false,
    nodes: input.nodes,
    getId: input.getId,
  });

  return {
    id: input.id,
    name: input.name,
    type: 'array',
    description: getDescription(schema),
    required: input.required,
    itemId,
  };
}

function getEnumNode(input: {
  id: string;
  name: string;
  schema: Record<string, unknown>;
  path: string;
  required: boolean;
  nullable: boolean;
}): FieldNode {
  const { schemaType } = getSchemaType(input.schema, input.path);
  if (schemaType !== 'string') {
    throw new Error(`Enum schema at "${input.path}" must use type "string".`);
  }
  if (!Array.isArray(input.schema.enum)) {
    throw new Error(`Enum schema at "${input.path}" must contain only string values.`);
  }

  const enumValues: string[] = [];
  for (const value of input.schema.enum) {
    if (typeof value === 'string') {
      enumValues.push(value);
      continue;
    }

    if (value === null && input.nullable) {
      continue;
    }

    throw new Error(
      input.nullable
        ? `Enum schema at "${input.path}" must contain only string values or null.`
        : `Enum schema at "${input.path}" must contain only string values.`,
    );
  }

  return {
    id: input.id,
    name: input.name,
    type: 'enum',
    description: getDescription(input.schema),
    required: input.required,
    nullable: input.nullable,
    enumValues,
  };
}

function assertSupportedKeywords(schema: Record<string, unknown>, path: string): void {
  for (const keyword of Object.keys(schema)) {
    if (!ALLOWED_KEYWORDS.has(keyword)) {
      throw new UnsupportedSchemaError(keyword, path);
    }
  }
}

function getSchemaType(
  schema: Record<string, unknown>,
  path: string,
): { schemaType: string; nullable: boolean } {
  const rawType = schema.type;
  if (typeof rawType === 'string') {
    if (!SUPPORTED_SCHEMA_TYPES.has(rawType)) {
      throw new UnsupportedSchemaError('type', path);
    }
    return { schemaType: rawType, nullable: false };
  }

  if (!Array.isArray(rawType)) {
    throw new Error(`Schema at "${path}" must define a type.`);
  }

  const nonNullTypes = rawType.filter((entry) => entry !== 'null');
  if (
    rawType.length !== 2 ||
    nonNullTypes.length !== 1 ||
    typeof nonNullTypes[0] !== 'string' ||
    !SUPPORTED_SCHEMA_TYPES.has(nonNullTypes[0])
  ) {
    throw new UnsupportedSchemaError('type', path);
  }

  return {
    schemaType: nonNullTypes[0],
    nullable: true,
  };
}

function getRequiredSet(required: unknown, path: string): Set<string> {
  if (required === undefined) {
    return new Set();
  }
  if (!Array.isArray(required) || required.some((value) => typeof value !== 'string')) {
    throw new Error(`Schema required at "${path}" must be an array of strings.`);
  }

  return new Set(required);
}

function getDescription(schema: Record<string, unknown>): string | undefined {
  return typeof schema.description === 'string' && schema.description.trim()
    ? schema.description
    : undefined;
}

function getSchemaRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error(`Schema at "${path}" must be an object.`);
  }

  return value;
}

function getChildPath(path: string, segment: string): string {
  if (!path || path === '$') {
    return segment;
  }

  return `${path}.${segment}`;
}
