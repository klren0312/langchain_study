---
name: number-sheep
description: 数羊技能：帮助用户通过数羊来入睡，当用户说想睡觉、失眠或需要放松时使用此技能
---

# 数羊技能 (Number Sheep Skill)

## 描述

这是一个帮助用户入睡的技能。通过数羊的方式，让用户放松心情，更容易入睡。

## 功能特性

- 🐑 自定义数羊数量（1-100只）
- ⏱️ 可调节数羊速度（慢速/正常/快速）
- 💤 温馨的晚安祝福

## 使用场景

当用户表达以下意图时调用此技能：
- "我想睡觉"
- "我失眠了"
- "帮我数羊"
- "睡不着"
- "需要放松"

## 参数说明

| 参数 | 类型 | 必填 | 默认值 | 描述 |
|------|------|------|--------|------|
| count | number | 是 | 50 | 要数的羊的数量（1-100） |
| speed | string | 否 | normal | 数羊速度：slow/normal/fast |

## 使用示例

```typescript
import { numberSheepSkill } from './skills/numberSheepSkill'

// 默认数羊（50只，正常速度）
await numberSheepSkill.invoke({ count: 50 })

// 慢速数羊
await numberSheepSkill.invoke({ count: 30, speed: 'slow' })

// 快速数羊
await numberSheepSkill.invoke({ count: 100, speed: 'fast' })
```

## 输出格式

```
🐑 第1只羊跳过了栅栏
🐑 第2只羊跳过了栅栏
...
🐑 第N只羊跳过了栅栏

✨ 数羊完成！共数了 N 只羊
💤 祝您有个好梦，晚安！
```

## 文件位置

- 主文件：`skills/numberSheepSkill.ts`
- 示例：`examples/numberSheepExample.ts`

## 注意事项

1. 推荐使用50-100只羊，太多可能会让用户等待过久
2. 慢速模式适合真正想要放松的用户
3. 快速模式适合想要快速数完的用户