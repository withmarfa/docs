import type { ReactNode } from 'react';
import { Box, Figure } from './figure';

export type TreeNode = {
  id: string;
  children?: readonly TreeNode[];
  left?: boolean;
};

// Fact from marfa's conformance: types/listing-subtree.
export const listings: readonly { title: string; nodes: readonly TreeNode[] }[] = [
  {
    title: 'List files',
    nodes: [{ id: 'core.file', children: [{ id: 'core.file.image', children: [{ id: 'app.example.receipt' }] }] }],
  },
  {
    title: 'List images',
    nodes: [{ id: 'core.file', left: true, children: [{ id: 'core.file.image', children: [{ id: 'app.example.receipt' }] }] }],
  },
];

// Each nested list names its role, because Safari drops the list semantics of a list drawn without markers (MDN, `list-style`, "Accessibility").
function Node({ node }: { node: TreeNode }): ReactNode {
  return (
    <li>
      <span className="marfa-ti-node" data-returned={!node.left || undefined} data-left={node.left || undefined}>
        <code>{node.id}</code>
        {node.left ? <span className="marfa-ti-note">Parent, not returned</span> : null}
      </span>
      {node.children?.length ? (
        <ul role="list">
          {node.children.map((child) => (
            <Node key={child.id} node={child} />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function TypeInheritance({ caption }: { caption?: ReactNode }) {
  return (
    <Figure label="Which types a listing of a type returns" caption={caption} className="marfa-ti">
      {listings.map((listing) => (
        <Box key={listing.title} title={listing.title}>
          <ul className="marfa-ti-tree" role="list">
            {listing.nodes.map((node) => (
              <Node key={node.id} node={node} />
            ))}
          </ul>
        </Box>
      ))}
    </Figure>
  );
}
