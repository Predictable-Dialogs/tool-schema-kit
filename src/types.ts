export type FieldType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'object'
  | 'array'
  | 'enum';

export interface FieldNode {
  id: string;
  name: string;
  type: FieldType;
  description?: string;
  required?: boolean;
  nullable?: boolean;
  additionalProperties?: boolean;
  enumValues?: string[];
  childIds?: string[];
  itemId?: string;
}

export interface SchemaTree {
  rootId: string;
  nodes: Record<string, FieldNode>;
}

export interface SupportedJsonSchema {
  type: string | string[];
  description?: string;
  properties?: Record<string, SupportedJsonSchema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: SupportedJsonSchema;
  enum?: Array<string | null>;
}
