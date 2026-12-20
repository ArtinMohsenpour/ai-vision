/** The collections whose new entries get an AI reply draft. */
export const enquiryCollections = ['form-submissions', 'quote-requests'] as const
export type EnquiryCollection = (typeof enquiryCollections)[number]

export const draftStatuses = ['pending', 'ready', 'failed', 'capped'] as const
export type DraftStatus = (typeof draftStatuses)[number]

/** Why a draft failed: n8n not reachable, the model or workflow failed, or no answer arrived. */
export const draftFailures = ['unreachable', 'model', 'stalled'] as const
export type DraftFailure = (typeof draftFailures)[number]

export const draftUrgencies = ['normal', 'urgent'] as const

/** Categories besides the published service slugs. */
export const extraCategories = ['support', 'other'] as const

export const DRAFT_MAX = 5000
export const SUMMARY_MAX = 200
/** A draft still pending after this long is shown as stalled, so the admin can ask again. */
export const STALLED_AFTER_MS = 10 * 60 * 1000
