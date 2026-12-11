import type { DocTopic } from './types'
import { DOCS_TOPICS_CORE } from './docsTopicsCore'
import { DOCS_TOPICS_ADVANCED } from './docsTopicsAdvanced'

export const DOC_TOPICS: DocTopic[] = [
  ...DOCS_TOPICS_CORE,
  ...DOCS_TOPICS_ADVANCED,
]
