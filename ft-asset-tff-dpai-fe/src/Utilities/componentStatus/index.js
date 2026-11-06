// Component status utility for Storybook stories

export const componentStatus = {
  getFigmaParameter: (category, componentName) => {
    return {
      parameters: {
        design: {
          type: 'figma',
          url: `https://www.figma.com/file/${category}/${componentName}`,
        },
      },
    };
  },
};

export default componentStatus;

// Made with Bob
