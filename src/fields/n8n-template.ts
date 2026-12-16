const N8N_TEMPLATE = /^https:\/\/n8n\.io\/workflows\/\d+(?:-[^\s/?#]*)?\/?$/

/** Accepts an empty value or a public n8n template URL such as https://n8n.io/workflows/1234-name. */
export function validateN8nTemplateUrl(value: unknown): true | string {
  if (value === undefined || value === null || value === '') return true
  if (typeof value !== 'string') return 'The n8n template URL must be text.'
  if (!value.trim() || N8N_TEMPLATE.test(value.trim())) return true
  return 'Enter an n8n template URL such as https://n8n.io/workflows/1234, or leave this empty.'
}
