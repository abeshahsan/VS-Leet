import globals from "globals";

// The extension (Node). The problem page in web/ has its own config with the React rules
// (web/eslint.config.js); `npm run lint` runs both.
export default [{
    ignores: ["dist/**", "web/**"],
}, {
    files: ["**/*.js"],
    languageOptions: {
        globals: {
            ...globals.commonjs,
            ...globals.node,
        },

        ecmaVersion: 2022,
        sourceType: "module",
    },

    rules: {
        "no-const-assign": "warn",
        "no-this-before-super": "warn",
        "no-undef": "warn",
        "no-unreachable": "warn",
        "no-unused-vars": "off",
        "constructor-super": "warn",
        "valid-typeof": "warn",
    },
}];
