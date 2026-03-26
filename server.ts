import express, { Request, Response } from 'express'
import cors from 'cors'
import path from 'path'
import { createDeepAgent, FilesystemBackend } from 'deepagents'
import { ChatOpenAI } from '@langchain/openai'
import * as dotenv from 'dotenv'
import { numberSheepSkill } from './skills/number-sheep/index'

// 加载环境变量
dotenv.config()

const app = express()
const PORT = process.env.PORT || 3000

// 中间件
app.use(cors())
app.use(express.json())
app.use(express.static(path.join(__dirname, 'public')))

// 从环境变量读取 API 配置
const apiKey = process.env.API_KEY
const modelName = process.env.MODEL_NAME
const baseURL = process.env.API_BASE_URL
const temperature = parseFloat(process.env.TEMPERATURE || '0.7')

// 创建 ChatOpenAI 实例
const chatOpenAi = new ChatOpenAI({
  model: modelName,
  apiKey,
  configuration: {
    baseURL,
  },
  temperature,
  streaming: true,
})

// 创建文件系统后端
const backend = new FilesystemBackend({ rootDir: process.cwd() })

// 创建 agent
const agent = createDeepAgent({
  model: chatOpenAi,
  backend: backend,
  tools: [numberSheepSkill],  // 注册为可执行的 tool
  skills: ['./skills/'],
})

// 存储会话历史
const sessions = new Map<string, Array<{ role: string; content: string }>>()

// 流式聊天接口
app.post('/api/chat', async (req: Request, res: Response) => {
  const { message, sessionId = 'default' } = req.body

  if (!message) {
    return res.status(400).json({ error: '消息不能为空' })
  }

  // 设置 SSE 头
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')

  try {
    // 获取或创建会话历史
    if (!sessions.has(sessionId)) {
      sessions.set(sessionId, [])
    }
    const history = sessions.get(sessionId)!
    history.push({ role: 'user', content: message })

    // 调用 agent
    const result = await agent.invoke({
      messages: history,
    } as any)

    // 调试：打印完整结果
    console.log('Agent result:', JSON.stringify(result, null, 2))

    // 提取助手回复 - 获取最后一个 AI 消息
    let assistantMessage = ''
    const messages = result.messages || []

    // 从后往前找最后一个 AI 消息
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i]
      if (msg.type === 'ai' || msg._getType?.() === 'ai') {
        const content = msg.content
        if (typeof content === 'string') {
          assistantMessage = content
        } else if (Array.isArray(content)) {
          assistantMessage = content.map(c => typeof c === 'object' && 'text' in c ? c.text : String(c)).join('')
        }
        break
      }
    }

    // 流式输出
    const chars = assistantMessage.split('')
    for (let i = 0; i < chars.length; i++) {
      res.write(`data: ${JSON.stringify({ content: chars[i], done: false })}\n\n`)
      // 添加小延迟模拟流式效果
      await new Promise((resolve) => setTimeout(resolve, 20))
    }

    // 保存助手回复到历史
    history.push({ role: 'assistant', content: assistantMessage })

    // 发送完成信号
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`)
    res.end()
  } catch (error) {
    console.error('Error:', error)
    res.write(`data: ${JSON.stringify({ error: '处理请求时出错', done: true })}\n\n`)
    res.end()
  }
})

// 清除会话历史
app.delete('/api/chat/:sessionId', (req: Request, res: Response) => {
  const sessionId = req.params.sessionId as string
  sessions.delete(sessionId)
  res.json({ success: true, message: '会话已清除' })
})

// 健康检查
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' })
})

// 启动服务器
app.listen(PORT, () => {
  console.log(`服务器运行在 http://localhost:${PORT}`)
  console.log(`聊天页面: http://localhost:${PORT}/chat.html`)
})
