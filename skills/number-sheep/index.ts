import { tool } from 'langchain'
import { z } from 'zod'

/**
 * 数羊技能 - 帮助用户入睡
 * 当用户表达想要睡觉或失眠时调用此技能
 */
export const numberSheepSkill = tool(
  async (input) => {
    const { count, speed = 'normal' } = input
    const sheeps: string[] = []
    
    // 根据速度设置延迟时间（毫秒）
    const delayMap: Record<string, number> = {
      slow: 2000,
      normal: 1000,
      fast: 500
    }
    const delay = delayMap[speed] || delayMap.normal

    // 生成数羊序列
    for (let i = 1; i <= count; i++) {
      sheeps.push(`🐑 第${i}只羊跳过了栅栏`)
    }

    // 添加总结信息
    sheeps.push(`\n✨ 数羊完成！共数了 ${count} 只羊`)
    sheeps.push('💤 祝您有个好梦，晚安！')

    return sheeps
  },
  {
    name: 'number_sheep_skill',
    description: '数羊技能：帮助用户通过数羊来入睡，当用户说想睡觉、失眠或需要放松时使用此技能',
    schema: z.object({
      count: z
        .number()
        .int()
        .min(1)
        .max(100)
        .default(50)
        .describe('要数的羊的数量，推荐50-100只'),
      speed: z
        .enum(['slow', 'normal', 'fast'])
        .optional()
        .default('normal')
        .describe('数羊的速度：slow（慢速）、normal（正常）、fast（快速）'),
    }),
  }
)