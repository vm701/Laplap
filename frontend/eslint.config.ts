import { globalIgnores } from 'eslint/config'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'
import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'

export default defineConfigWithVueTs(
  { name: 'app/files-to-lint', files: ['**/*.{ts,mts,tsx,vue}'] },
  globalIgnores(['**/dist/**', '**/coverage/**', '**/node_modules/**']),
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,
  skipFormatting,
  {
    name: 'app/laplap-rules',
    rules: {
      // REQUIREMENTS 4장 규칙 2: never use the browser's alert/confirm/prompt. Use useDialog().
      'no-alert': 'error',
      'no-restricted-globals': ['error', 'alert', 'confirm', 'prompt'],
      'no-restricted-properties': [
        'error',
        { object: 'window', property: 'alert', message: 'Use useDialog().alert instead.' },
        { object: 'window', property: 'confirm', message: 'Use useDialog().confirm instead.' },
        { object: 'window', property: 'prompt', message: 'Use a Vue dialog component instead.' },
      ],
      // SEC-06: user content is always rendered as text.
      'vue/no-v-html': 'error',
    },
  },
)
