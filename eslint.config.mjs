import globals from "globals";

const rules = {
    "no-const-assign": "warn",
    "no-this-before-super": "warn",
    "no-undef": "warn",
    "no-unreachable": "warn",
    "no-unused-vars": "off",
    "constructor-super": "warn",
    "valid-typeof": "warn",
};

export default [{
    ignores: ["dist/**", "web/dist/**", "web/.parcel-cache/**"],
}, {
    files: ["**/*.js"],
    ignores: ["web/src/**"],
    languageOptions: {
        globals: {
            ...globals.commonjs,
            ...globals.node,
            ...globals.mocha,
        },

        ecmaVersion: 2022,
        sourceType: "module",
    },

    rules,
}, {
    // The problem page (React, built by Parcel, runs in the webview)
    files: ["web/src/**/*.{js,jsx}"],
    languageOptions: {
        globals: {
            ...globals.browser,
        },
        ecmaVersion: 2022,
        sourceType: "module",
        parserOptions: { ecmaFeatures: { jsx: true } },
    },

    rules,
}];
