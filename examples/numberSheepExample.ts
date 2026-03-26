import { numberSheepSkill } from '../skills/numberSheep/index'

/**
 * 数羊技能使用示例
 */
async function runNumberSheepExample() {
  console.log('🐑 数羊技能示例\n')

  // 示例1: 默认数羊（50只，正常速度）
  console.log('示例1: 默认数羊')
  const result1 = await numberSheepSkill.invoke({ count: 10 })
  console.log(result1.join('\n'))
  console.log('\n')

  // 示例2: 慢速数羊
  console.log('示例2: 慢速数羊')
  const result2 = await numberSheepSkill.invoke({ count: 5, speed: 'slow' })
  console.log(result2.join('\n'))
  console.log('\n')

  // 示例3: 快速数羊
  console.log('示例3: 快速数羊')
  const result3 = await numberSheepSkill.invoke({ count: 20, speed: 'fast' })
  console.log(result3.join('\n'))
}

// 运行示例
runNumberSheepExample().catch(console.error)