const replaceViteBaseUrl = ({ types }) => ({
  visitor: {
    MemberExpression(path) {
      const { node } = path;
      const envAccess = node.object;
      const importMeta = envAccess?.object;

      if (
        node.computed === false &&
        ["BASE_URL", "DEV"].includes(node.property.name) &&
        envAccess?.type === "MemberExpression" &&
        envAccess.property.name === "env" &&
        importMeta?.type === "MetaProperty" &&
        importMeta.meta.name === "import" &&
        importMeta.property.name === "meta"
      ) {
        path.replaceWith(node.property.name === "BASE_URL"
          ? types.stringLiteral("/")
          : types.booleanLiteral(process.env.NODE_ENV !== "production"));
      }
    },
  },
});

module.exports = {
  testEnvironment: "jsdom",
  testMatch: ["<rootDir>/src/**/*.test.[jt]s?(x)"],
  setupFilesAfterEnv: ["<rootDir>/src/test/setupTests.js"],
  transform: {
    "^.+\\.[jt]sx?$": [
      "babel-jest",
      { plugins: [replaceViteBaseUrl] }
    ]
  },
  moduleNameMapper: {
    "\\.(css)$": "<rootDir>/src/test/styleMock.cjs",
    "^react$": "<rootDir>/node_modules/react",
    "^react-dom$": "<rootDir>/node_modules/react-dom",
    "^react/(.*)$": "<rootDir>/node_modules/react/$1",
    "^react-dom/(.*)$": "<rootDir>/node_modules/react-dom/$1"
  }
};
