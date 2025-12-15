import { tool } from 'langchain'
import { z } from 'zod'

export const numberSheep = tool(
  (input) => {
    const { count } = input
    let sheeps = ''
    for (let i = 1; i <= count; i++) {
      sheeps += `${i}只羊 🐑\n`
    }
    return `开始数羊啦～\n${sheeps}\n晚安，祝你好梦😊`
  },
  {
    name: 'number_sheep',
    description: 'Count sheep to help users fall asleep',
    schema: z.object({
      count: z
        .number()
        .int()
        .min(1)
        .max(1000)
        .describe('The number of sheep to count'),
    }),
  }
)
