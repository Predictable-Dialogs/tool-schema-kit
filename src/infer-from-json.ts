import type { FieldNode, SchemaTree } from './types';

type IdFactory = () => string;

const ROOT_ID = 'root';
const NULLABLE_FIELD_TYPES = new Set<FieldNode['type']>([
  'string',
  'number',
  'integer',
  'boolean',
  'enum',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const getIdFactory = (): IdFactory => {
  let nextId = 1;
  return () => `node_${nextId++}`;
};

export function inferTreeFromJson(json: unknown): SchemaTree {
  const nodes: Record<string, FieldNode> = {
    [ROOT_ID]: {
      id: ROOT_ID,
      name: '',
      type: 'object',
      childIds: [],
    },
  };
  const getId = getIdFactory();

  if (isRecord(json)) {
    nodes[ROOT_ID].childIds = Object.entries(json).map(([name, value]) =>
      addInferredNode({
        name,
        value,
        nodes,
        getId,
      }),
    );
  }

  return {
    rootId: ROOT_ID,
    nodes,
  };
}

function addInferredNode(input: {
  name: string;
  value: unknown;
  nodes: Record<string, FieldNode>;
  getId: IdFactory;
}): string {
  const id = input.getId();
  const node = getNodeFromValue({
    id,
    name: input.name,
    value: input.value,
    nodes: input.nodes,
    getId: input.getId,
  });
  input.nodes[id] = node;
  return id;
}

function getNodeFromValue(input: {
  id: string;
  name: string;
  value: unknown;
  nodes: Record<string, FieldNode>;
  getId: IdFactory;
}): FieldNode {
  if (input.value === null) {
    return {
      id: input.id,
      name: input.name,
      type: 'string',
      required: false,
      nullable: true,
    };
  }

  if (Array.isArray(input.value)) {
    const itemId = input.getId();
    input.nodes[itemId] = getArrayItemNode({
      id: itemId,
      values: input.value,
      nodes: input.nodes,
      getId: input.getId,
    });
    return {
      id: input.id,
      name: input.name,
      type: 'array',
      required: false,
      itemId,
    };
  }

  if (isRecord(input.value)) {
    const childIds = Object.entries(input.value).map(([name, value]) =>
      addInferredNode({
        name,
        value,
        nodes: input.nodes,
        getId: input.getId,
      }),
    );
    return {
      id: input.id,
      name: input.name,
      type: 'object',
      required: false,
      childIds,
    };
  }

  if (typeof input.value === 'number') {
    return {
      id: input.id,
      name: input.name,
      type: Number.isInteger(input.value) ? 'integer' : 'number',
      required: false,
    };
  }

  if (typeof input.value === 'boolean') {
    return {
      id: input.id,
      name: input.name,
      type: 'boolean',
      required: false,
    };
  }

  return {
    id: input.id,
    name: input.name,
    type: 'string',
    required: false,
  };
}

function getArrayItemNode(input: {
  id: string;
  values: unknown[];
  nodes: Record<string, FieldNode>;
  getId: IdFactory;
}): FieldNode {
  const objectValues = input.values.filter(isRecord);
  if (objectValues.length > 0) {
    const merged: Record<string, unknown> = {};
    const nullableKeys = new Set<string>();
    for (const value of objectValues) {
      for (const [key, childValue] of Object.entries(value)) {
        if (childValue === null) {
          nullableKeys.add(key);
        }
        if (!Object.prototype.hasOwnProperty.call(merged, key) || merged[key] === null) {
          merged[key] = childValue;
        }
      }
    }

    const childIds = Object.entries(merged).map(([name, value]) => {
      const childId = addInferredNode({
        name,
        value,
        nodes: input.nodes,
        getId: input.getId,
      });
      const child = input.nodes[childId];
      if (nullableKeys.has(name) && child && canBeNullable(child)) {
        input.nodes[childId] = {
          ...child,
          nullable: true,
        };
      }
      return childId;
    });

    return {
      id: input.id,
      name: '',
      type: 'object',
      required: false,
      childIds,
    };
  }

  const sample = input.values.find((value) => value !== null);
  const node = getNodeFromValue({
    id: input.id,
    name: '',
    value: sample ?? null,
    nodes: input.nodes,
    getId: input.getId,
  });

  if (
    input.values.some((value) => value === null) &&
    canBeNullable(node)
  ) {
    return {
      ...node,
      nullable: true,
    };
  }

  return node;
}

function canBeNullable(node: FieldNode): boolean {
  return NULLABLE_FIELD_TYPES.has(node.type);
}
