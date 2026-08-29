import { describe, expect, it } from 'vitest';
import { validateTree, type SchemaTree } from '../src';

describe('validateTree', () => {
  it('accepts a well-formed tree', () => {
    const tree: SchemaTree = {
      rootId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: '',
          type: 'object',
          childIds: ['agentId', 'mode', 'prompts'],
        },
        agentId: {
          id: 'agentId',
          name: 'agentId',
          type: 'string',
        },
        mode: {
          id: 'mode',
          name: 'mode',
          type: 'enum',
          enumValues: ['auto'],
        },
        prompts: {
          id: 'prompts',
          name: 'prompts',
          type: 'array',
          itemId: 'promptItem',
        },
        promptItem: {
          id: 'promptItem',
          name: '',
          type: 'string',
        },
      },
    };

    expect(validateTree(tree)).toEqual({ valid: true, errors: [] });
  });

  it('reports structural errors', () => {
    const tree: SchemaTree = {
      rootId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: '',
          type: 'object',
          childIds: ['first', 'second', 'missing', 'list', 'emptyEnum'],
        },
        first: {
          id: 'first',
          name: 'agentId',
          type: 'string',
        },
        second: {
          id: 'second',
          name: 'agentId',
          type: 'number',
        },
        list: {
          id: 'list',
          name: 'items',
          type: 'array',
        },
        emptyEnum: {
          id: 'emptyEnum',
          name: 'mode',
          type: 'enum',
          enumValues: [],
        },
      },
    };

    const result = validateTree(tree);

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual([
      'Object field "root" has duplicate child name "agentId".',
      'Object field "root" references missing child "missing".',
      'Array field "items" must define an item schema.',
      'Enum field "mode" must define at least one value.',
    ]);
  });

  it('rejects invalid enum entries', () => {
    const tree: SchemaTree = {
      rootId: 'root',
      nodes: {
        root: {
          id: 'root',
          name: '',
          type: 'object',
          childIds: ['mode'],
        },
        mode: {
          id: 'mode',
          name: 'mode',
          type: 'enum',
          enumValues: ['ok', '', '   ', 1] as unknown as string[],
        },
      },
    };

    expect(validateTree(tree)).toEqual({
      valid: false,
      errors: [
        'Enum field "mode" value at index 1 cannot be blank.',
        'Enum field "mode" value at index 2 cannot be blank.',
        'Enum field "mode" value at index 3 must be a string.',
      ],
    });
  });
});
