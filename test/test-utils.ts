import type { FieldNode, SchemaTree } from '../src';

export function getRootChildren(tree: SchemaTree): FieldNode[] {
  const root = tree.nodes[tree.rootId];
  return (root.childIds || []).map((id) => tree.nodes[id]);
}

export function getChild(tree: SchemaTree, parent: FieldNode, name: string): FieldNode {
  const child = (parent.childIds || [])
    .map((id) => tree.nodes[id])
    .find((node) => node.name === name);

  if (!child) {
    throw new Error(`Missing child ${name}`);
  }

  return child;
}
