import type { FieldNode, SchemaTree } from './types';

const SUPPORTED_FIELD_TYPES = new Set([
  'string',
  'number',
  'integer',
  'boolean',
  'object',
  'array',
  'enum',
]);
const NULLABLE_FIELD_TYPES = new Set(['string', 'number', 'integer', 'boolean', 'enum']);

export function validateTree(tree: SchemaTree): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!tree || typeof tree !== 'object') {
    return {
      valid: false,
      errors: ['Schema tree must be an object.'],
    };
  }

  const nodes = (tree as SchemaTree).nodes;
  if (!nodes || typeof nodes !== 'object' || Array.isArray(nodes)) {
    return {
      valid: false,
      errors: ['Schema tree nodes must be an object.'],
    };
  }

  const rootId = typeof (tree as SchemaTree).rootId === 'string'
    ? (tree as SchemaTree).rootId
    : '';
  const root = nodes[rootId];

  if (!root) {
    errors.push('Schema tree root node is missing.');
    return { valid: false, errors };
  }

  if (root.type !== 'object') {
    errors.push('Schema tree root node must be an object.');
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  validateNode({
    tree,
    node: root,
    path: 'root',
    requiresName: false,
    visiting,
    visited,
    errors,
  });

  return {
    valid: errors.length === 0,
    errors,
  };
}

function validateNode(input: {
  tree: SchemaTree;
  node: FieldNode;
  path: string;
  requiresName: boolean;
  visiting: Set<string>;
  visited: Set<string>;
  errors: string[];
}): void {
  const { tree, node, path, requiresName, visiting, visited, errors } = input;
  const nodeName = getNodeName(node);

  if (visiting.has(node.id)) {
    errors.push(`Schema tree contains a cycle at "${path}".`);
    return;
  }
  if (visited.has(node.id)) {
    return;
  }

  visiting.add(node.id);

  if (!SUPPORTED_FIELD_TYPES.has(node.type)) {
    errors.push(`Field "${path}" has unsupported type "${node.type}".`);
  }

  if (requiresName && !nodeName.trim()) {
    errors.push(`Field "${path}" must have a name.`);
  }

  if (node.nullable && !NULLABLE_FIELD_TYPES.has(node.type)) {
    errors.push(`Field "${path}" cannot be nullable.`);
  }

  if (
    node.additionalProperties !== undefined &&
    (node.type !== 'object' || typeof node.additionalProperties !== 'boolean')
  ) {
    errors.push(`Field "${path}" supports additionalProperties only as a boolean on an object.`);
  }

  if (node.type === 'object') {
    validateObjectNode({
      tree,
      node,
      path,
      visiting,
      visited,
      errors,
    });
  }

  if (node.type === 'array') {
    validateArrayNode({
      tree,
      node,
      path,
      visiting,
      visited,
      errors,
    });
  }

  if (node.type === 'enum') {
    validateEnumNode(node, path, errors);
  }

  visiting.delete(node.id);
  visited.add(node.id);
}

function validateEnumNode(node: FieldNode, path: string, errors: string[]): void {
  if (!Array.isArray(node.enumValues)) {
    errors.push(`Enum field "${path}" must define at least one value.`);
    return;
  }

  if (node.enumValues.length === 0) {
    errors.push(`Enum field "${path}" must define at least one value.`);
    return;
  }

  node.enumValues.forEach((value, index) => {
    if (typeof value !== 'string') {
      errors.push(`Enum field "${path}" value at index ${index} must be a string.`);
      return;
    }

    if (!value.trim()) {
      errors.push(`Enum field "${path}" value at index ${index} cannot be blank.`);
    }
  });
}

function validateObjectNode(input: {
  tree: SchemaTree;
  node: FieldNode;
  path: string;
  visiting: Set<string>;
  visited: Set<string>;
  errors: string[];
}): void {
  const { tree, node, path, visiting, visited, errors } = input;
  const names = new Set<string>();
  if (node.childIds !== undefined && !Array.isArray(node.childIds)) {
    errors.push(`Object field "${path}" childIds must be an array.`);
    return;
  }

  for (const childId of node.childIds || []) {
    if (typeof childId !== 'string') {
      errors.push(`Object field "${path}" has an invalid child reference.`);
      continue;
    }

    const child = tree.nodes[childId];
    if (!child) {
      errors.push(`Object field "${path}" references missing child "${childId}".`);
      continue;
    }

    const childName = getNodeName(child).trim();
    if (childName && names.has(childName)) {
      errors.push(`Object field "${path}" has duplicate child name "${childName}".`);
    }
    names.add(childName);

    validateNode({
      tree,
      node: child,
      path: path === 'root' ? childName || child.id : `${path}.${childName || child.id}`,
      requiresName: true,
      visiting,
      visited,
      errors,
    });
  }
}

function validateArrayNode(input: {
  tree: SchemaTree;
  node: FieldNode;
  path: string;
  visiting: Set<string>;
  visited: Set<string>;
  errors: string[];
}): void {
  const { tree, node, path, visiting, visited, errors } = input;
  if (!node.itemId) {
    errors.push(`Array field "${path}" must define an item schema.`);
    return;
  }
  if (typeof node.itemId !== 'string') {
    errors.push(`Array field "${path}" has an invalid item reference.`);
    return;
  }

  const item = tree.nodes[node.itemId];
  if (!item) {
    errors.push(`Array field "${path}" references missing item "${node.itemId}".`);
    return;
  }

  validateNode({
    tree,
    node: item,
    path: `${path}.items`,
    requiresName: false,
    visiting,
    visited,
    errors,
  });
}

function getNodeName(node: FieldNode): string {
  return typeof node.name === 'string' ? node.name : '';
}
