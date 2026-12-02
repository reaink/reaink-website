import { satteri } from "@astrojs/markdown-satteri";

// An SVG without intrinsic dimensions lets the image reserve its real aspect ratio.
export const viewportPlaceholder = "data:image/svg+xml,%3Csvg%20xmlns='http://www.w3.org/2000/svg'/%3E";

export const viewportMarkdown = satteri({
  hastPlugins: [{
    name: "viewport-images",
    element: {
      filter: ["img"],
      visit(node, ctx) {
        const parent = ctx.parent(node);
        if (!node.properties.src || (parent?.type === "element" && parent.tagName === "picture")) return;
        ctx.replaceNode(node, {
          type: "element",
          tagName: "picture",
          properties: { "data-viewport-image": "", style: "display:contents" },
          children: [
            { type: "element", tagName: "source", properties: {
              media: "(scripting: enabled)",
              srcSet: viewportPlaceholder,
            }, children: [] },
            { ...node, properties: { ...node.properties, loading: "lazy", decoding: "async" } },
          ],
        });
      },
    },
  }],
});
