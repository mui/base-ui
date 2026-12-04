import { visit } from 'unist-util-visit';

/** Treat <kbd> as normal tags, keeping attributes such as `platform` */
export default function rehypeKbd() {
  return (tree) => {
    visit(tree, (node) => {
      if (node.name === 'kbd') {
        node.tagName = 'kbd';
        node.type = 'element';
        node.properties = Object.fromEntries(
          (node.attributes ?? [])
            .filter((attribute) => typeof attribute.value === 'string')
            .map((attribute) => [attribute.name, attribute.value]),
        );
        delete node.data;
      }
    });
  };
}
