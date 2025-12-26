import { createMiddleware } from 'langchain'
import z from 'zod'

const contextSchema = z.object({
  userName: z.string(),
})
export const loggingMiddleware = createMiddleware({
  name: 'Logging',
  contextSchema,
  beforeModel: (_state, runtime) => {
    console.log(`Processing request for user: ${runtime.context?.userName}`)
    return
  },
  afterModel: (_state, runtime) => {
    console.log(`Completed request for user: ${runtime.context?.userName}`)
    return
  },
})
