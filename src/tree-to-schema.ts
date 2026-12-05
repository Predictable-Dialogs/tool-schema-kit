import type { FieldNode, SchemaTree, SupportedJsonSchema } from './types';

const PRIMITIVE_TYPES = new Set(['string', 'number', 'integer', 'boolean']);

export function treeToSchema(tree: SchemaTree): SupportedJsonSchema {
  const root = tree.nodes[tree.rootId];
  if (!root) {
    throw new Error('Schema tree root node is missing.');
  }

  return nodeToSchema(root, tree);
}

function nodeToSchema(node: FieldNode, tree: SchemaTree): SupportedJsonSchema {
  if (node.type === 'object') {
    const properties: Record<string, SupportedJsonSchema> = {};
    const required: string[] = [];

    for (const childId of node.childIds || []) {
      const child = getNode(tree, childId);
      const name = child.name.trim();
      properties[name] = nodeToSchema(child, tree);
      if (child.required) {
        required.push(name);
      }
    }

    return withDescription(node, {
      type: 'object',
      properties,
      required,
      additionalProperties: node.additionalProperties === true,
    });
  }

  if (node.type === 'array') {
    const item = getNode(tree, node.itemId || '');
    return withDescription(node, {
      type: 'array',
      items: nodeToSchema(item, tree),
    });
  }

  if (node.type === 'enum') {
    return withDescription(node, {
      type: getTypeValue('string', node.nullable),
      enum: getEnumValues(node),
    });
  }

  if (!PRIMITIVE_TYPES.has(node.type)) {
    throw new Error(`Unsupported field type "${node.type}".`);
  }

  return withDescription(node, {
    type: getTypeValue(node.type, node.nullable),
  });
}

function getNode(tree: SchemaTree, id: string): FieldNode {
  const node = tree.nodes[id];
  if (!node) {
    throw new Error(`Schema tree node "${id}" is missing.`);
  }

  return node;
}

function getTypeValue(type: string, nullable?: boolean): string | string[] {
  return nullable ? [type, 'null'] : type;
}

function getEnumValues(node: FieldNode): Array<string | null> {
  const values: Array<string | null> = [];
  for (const value of node.enumValues || []) {
    if (!values.includes(value)) {
      values.push(value);
    }
  }

  if (node.nullable && !values.includes(null)) {
    values.push(null);
  }

  return values;
}

function withDescription(node: FieldNode, schema: SupportedJsonSchema): SupportedJsonSchema {
  if (!node.description?.trim()) {
    return schema;
  }

  return {
    ...schema,
    description: node.description,
  };
}
