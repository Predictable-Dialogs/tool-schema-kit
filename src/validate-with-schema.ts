import type { SupportedJsonSchema } from './types';

export interface SchemaValidationResult {
  valid: boolean;
  errors: string[];
}

export interface SchemaValidationOptions {
  allowAdditionalProperties?: boolean;
  requireAtLeastOneValidProperty?: boolean;
}

interface ValidationState {
  validPropertyCount: number;
}

type CompiledSchema =
  | { kind: 'string'; nullable: boolean }
  | { kind: 'number'; nullable: boolean; integer: boolean }
  | { kind: 'boolean'; nullable: boolean }
  | {
      kind: 'object';
      properties: Record<string, CompiledSchema>;
      required: Set<string>;
      additionalProperties: boolean;
    }
  | { kind: 'array'; items: CompiledSchema }
  | { kind: 'enum'; nullable: boolean; values: Set<string | null> };

const SUPPORTED_TYPES = new Set([
  'string',
  'number',
  'integer',
  'boolean',
  'object',
  'array',
]);
const NULLABLE_TYPES = new Set(['string', 'number', 'integer', 'boolean']);
const ALLOWED_KEYWORDS = new Set([
  'type',
  'description',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
]);
const MAX_ERRORS = 20;
const compiledSchemaCache = new WeakMap<object, CompiledSchema>();

export function validateWithSchema(
  schema: unknown,
  value: unknown,
  options: SchemaValidationOptions = {},
): SchemaValidationResult {
  const errors: string[] = [];
  const compiledSchema = compileSchema(schema, '$', errors);
  if (!compiledSchema) {
    return { valid: false, errors };
  }

  const state: ValidationState = { validPropertyCount: 0 };
  validateValue(compiledSchema, value, '$', errors, options, state);
  if (options.requireAtLeastOneValidProperty && state.validPropertyCount === 0) {
    addError(errors, 'Value must contain at least one valid schema-defined field.');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function compileSchema(schema: unknown, path: string, errors: string[]): CompiledSchema | null {
  if (!isRecord(schema)) {
    addError(errors, `Schema at "${path}" must be an object.`);
    return null;
  }

  const cached = compiledSchemaCache.get(schema);
  if (cached) {
    return cached;
  }

  const compiled = compileSchemaRecord(schema as unknown as SupportedJsonSchema, path, errors);
  if (compiled) {
    compiledSchemaCache.set(schema, compiled);
  }

  return compiled;
}

function compileSchemaRecord(
  schema: SupportedJsonSchema,
  path: string,
  errors: string[],
): CompiledSchema | null {
  for (const keyword of Object.keys(schema)) {
    if (!ALLOWED_KEYWORDS.has(keyword)) {
      addError(errors, `Schema at "${path}" contains unsupported keyword "${keyword}".`);
      return null;
    }
  }

  const { schemaType, nullable } = getSchemaType(schema, path, errors);
  if (!schemaType || hasTooManyErrors(errors)) {
    return null;
  }

  if (schema.enum !== undefined) {
    if (schemaType !== 'string') {
      addError(errors, `Enum schema at "${path}" must use type "string".`);
      return null;
    }

    if (!Array.isArray(schema.enum)) {
      addError(errors, `Enum schema at "${path}" must define enum values.`);
      return null;
    }

    const values = new Set<string | null>();
    for (const enumValue of schema.enum) {
      if (typeof enumValue === 'string') {
        values.add(enumValue);
        continue;
      }

      if (enumValue === null && nullable) {
        values.add(enumValue);
        continue;
      }

      addError(errors, `Enum schema at "${path}" contains an unsupported value.`);
      return null;
    }

    return { kind: 'enum', nullable, values };
  }

  if (nullable && !NULLABLE_TYPES.has(schemaType)) {
    addError(errors, `Nullable ${schemaType} schemas are not supported at "${path}".`);
    return null;
  }

  if (schemaType === 'object') {
    return compileObjectSchema(schema, path, errors);
  }

  if (schemaType === 'array') {
    return compileArraySchema(schema, path, errors);
  }

  if (schemaType === 'number' || schemaType === 'integer') {
    return { kind: 'number', nullable, integer: schemaType === 'integer' };
  }

  if (schemaType === 'string' || schemaType === 'boolean') {
    return { kind: schemaType, nullable };
  }

  addError(errors, `Schema at "${path}" has unsupported type "${schemaType}".`);
  return null;
}

function compileObjectSchema(
  schema: SupportedJsonSchema,
  path: string,
  errors: string[],
): CompiledSchema | null {
  if (
    schema.additionalProperties !== undefined &&
    typeof schema.additionalProperties !== 'boolean'
  ) {
    addError(errors, `Object schema at "${path}" additionalProperties must be a boolean.`);
    return null;
  }

  if (schema.properties !== undefined && !isRecord(schema.properties)) {
    addError(errors, `Object schema at "${path}" properties must be an object.`);
    return null;
  }

  const rawRequired = schema.required ?? [];
  if (!Array.isArray(rawRequired)) {
    addError(errors, `Object schema at "${path}" required must be an array.`);
    return null;
  }

  const properties: Record<string, CompiledSchema> = {};
  const rawProperties = schema.properties ?? {};
  for (const [name, childSchema] of Object.entries(rawProperties)) {
    if (hasTooManyErrors(errors)) {
      break;
    }

    const compiledChild = compileSchema(childSchema, getPropertyPath(path, name), errors);
    if (compiledChild) {
      properties[name] = compiledChild;
    }
  }

  const required = new Set<string>();
  for (const requiredName of rawRequired) {
    if (typeof requiredName !== 'string') {
      addError(errors, `Object schema at "${path}" has a non-string required field.`);
      continue;
    }

    if (!Object.prototype.hasOwnProperty.call(rawProperties, requiredName)) {
      addError(errors, `Required schema field "${requiredName}" is not defined at "${path}".`);
      continue;
    }

    required.add(requiredName);
  }

  if (errors.length > 0) {
    return null;
  }

  return {
    kind: 'object',
    properties,
    required,
    additionalProperties: schema.additionalProperties !== false,
  };
}

function compileArraySchema(
  schema: SupportedJsonSchema,
  path: string,
  errors: string[],
): CompiledSchema | null {
  if (!Object.prototype.hasOwnProperty.call(schema, 'items')) {
    addError(errors, `Array schema at "${path}" must define items.`);
    return null;
  }

  const items = compileSchema(schema.items, `${path}.items`, errors);
  return items ? { kind: 'array', items } : null;
}

function getSchemaType(
  schema: SupportedJsonSchema,
  path: string,
  errors: string[],
): { schemaType: string | null; nullable: boolean } {
  const rawType = schema.type;
  if (typeof rawType === 'string') {
    if (!SUPPORTED_TYPES.has(rawType)) {
      addError(errors, `Schema at "${path}" has unsupported type "${rawType}".`);
      return { schemaType: null, nullable: false };
    }

    return { schemaType: rawType, nullable: false };
  }

  if (!Array.isArray(rawType)) {
    addError(errors, `Schema at "${path}" must define a type.`);
    return { schemaType: null, nullable: false };
  }

  const nonNullTypes = rawType.filter((entry) => entry !== 'null');
  if (
    rawType.length !== 2 ||
    nonNullTypes.length !== 1 ||
    typeof nonNullTypes[0] !== 'string' ||
    !SUPPORTED_TYPES.has(nonNullTypes[0])
  ) {
    addError(errors, `Schema at "${path}" has unsupported nullable type.`);
    return { schemaType: null, nullable: false };
  }

  return { schemaType: nonNullTypes[0], nullable: true };
}

function validateValue(
  schema: CompiledSchema,
  value: unknown,
  path: string,
  errors: string[],
  options: SchemaValidationOptions,
  state: ValidationState,
): void {
  if (hasTooManyErrors(errors)) {
    return;
  }

  if ('nullable' in schema && schema.nullable && value === null) {
    return;
  }

  switch (schema.kind) {
    case 'string':
      if (typeof value !== 'string') {
        addError(errors, `Value at "${path}" must be a string.`);
      }
      return;
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        addError(errors, `Value at "${path}" must be a ${schema.integer ? 'integer' : 'number'}.`);
        return;
      }
      if (schema.integer && !Number.isInteger(value)) {
        addError(errors, `Value at "${path}" must be an integer.`);
      }
      return;
    case 'boolean':
      if (typeof value !== 'boolean') {
        addError(errors, `Value at "${path}" must be a boolean.`);
      }
      return;
    case 'enum':
      if (!schema.values.has(value as string | null)) {
        addError(errors, `Value at "${path}" must be one of the allowed enum values.`);
      }
      return;
    case 'object':
      validateObjectValue(schema, value, path, errors, options, state);
      return;
    case 'array':
      validateArrayValue(schema, value, path, errors, options, state);
      return;
  }
}

function validateObjectValue(
  schema: Extract<CompiledSchema, { kind: 'object' }>,
  value: unknown,
  path: string,
  errors: string[],
  options: SchemaValidationOptions,
  state: ValidationState,
): void {
  if (!isRecord(value)) {
    addError(errors, `Value at "${path}" must be an object.`);
    return;
  }

  for (const requiredName of schema.required) {
    if (!Object.prototype.hasOwnProperty.call(value, requiredName)) {
      addError(errors, `Value at "${path}" is missing required field "${requiredName}".`);
      if (hasTooManyErrors(errors)) {
        return;
      }
    }
  }

  for (const [name, childValue] of Object.entries(value)) {
    const childSchema = schema.properties[name];
    if (!childSchema) {
      if (!options.allowAdditionalProperties && !schema.additionalProperties) {
        addError(errors, `Value at "${path}" has unexpected field "${name}".`);
      }
      continue;
    }

    const errorCountBefore = errors.length;
    validateValue(childSchema, childValue, getPropertyPath(path, name), errors, options, state);
    if (errors.length === errorCountBefore) {
      state.validPropertyCount += 1;
    }

    if (hasTooManyErrors(errors)) {
      return;
    }
  }
}

function validateArrayValue(
  schema: Extract<CompiledSchema, { kind: 'array' }>,
  value: unknown,
  path: string,
  errors: string[],
  options: SchemaValidationOptions,
  state: ValidationState,
): void {
  if (!Array.isArray(value)) {
    addError(errors, `Value at "${path}" must be an array.`);
    return;
  }

  for (let index = 0; index < value.length; index += 1) {
    validateValue(schema.items, value[index], `${path}[${index}]`, errors, options, state);
    if (hasTooManyErrors(errors)) {
      return;
    }
  }
}

function getPropertyPath(path: string, name: string): string {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)
    ? `${path}.${name}`
    : `${path}[${JSON.stringify(name)}]`;
}

function addError(errors: string[], error: string): void {
  if (errors.length < MAX_ERRORS) {
    errors.push(error);
  }
}

function hasTooManyErrors(errors: string[]): boolean {
  return errors.length >= MAX_ERRORS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
