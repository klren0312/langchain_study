import { createDeepAgent, FilesystemBackend } from 'deepagents'
import { ChatOpenAI } from '@langchain/openai'
import { numberSheep } from './tools/numberSheep'
import * as dotenv from 'dotenv'

// 加载环境变量
dotenv.config()

// 从环境变量读取 API 配置（推荐生产环境使用）
const apiKey = process.env.API_KEY
const modelName = process.env.MODEL_NAME
const baseURL = process.env.API_BASE_URL
const temperature = parseFloat(process.env.TEMPERATURE || '0.7')
const streaming = process.env.STREAMING === 'true'

const chatOpenAi = new ChatOpenAI({
  model: modelName,
  apiKey,
  configuration: {
    baseURL,
  },
  temperature,
  streaming,
})

;(async () => {
  // 创建文件系统后端，用于加载skills
  const backend = new FilesystemBackend({ rootDir: process.cwd() })
  
    const agent = createDeepAgent({
      model: chatOpenAi,
      // tools: [numberSheep],
      backend: backend,
      skills: ["./skills/"],
    })

  const result = await agent.invoke({
    messages: [
      {
        role: "user",
        content: "I want to sleep",
      },
    ],
  } as any)
  console.log(result)
})()
