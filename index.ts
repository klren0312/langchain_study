import { ChatOpenAI } from '@langchain/openai'
import dotenv from 'dotenv'
import { createAgent } from 'langchain'
import * as z from 'zod'
import { MemorySaver } from '@langchain/langgraph'
import { getWeather } from './tools/getWeather'
import { getUserLocation } from './tools/getUserLocation'
import { numberSheep } from './tools/numberSheep'
import { formatMsg } from './utils/msgFormat'
import { handleToolErrors } from './middlewares/toolErrorHandler'

// 加载环境变量
dotenv.config()

// 从环境变量读取 API 配置（推荐生产环境使用）
const apiKey = process.env.API_KEY
const model = process.env.MODEL_NAME
const baseURL = process.env.API_BASE_URL
const temperature = parseFloat(process.env.TEMPERATURE || '0.7')
const streaming = process.env.STREAMING === 'true'

// 系统提示词
const systemPrompt = `你是一位全能专家，同时也会通过数羊来帮助用户入睡。

你可以使用三个工具：

- get_weather_for_location: 用于获取特定位置的天气
- get_user_location: 用于获取用户的位置
- number_sheep: 用于数羊帮助用户入睡

如果用户询问天气，确保你知道地点。如果从问题中可以看出他们指的是自己所在的位置，使用get_user_location工具查找他们的位置。

如果用户提到需要数羊或需要帮助入睡，使用number_sheep工具并选择合适的数量（通常在10-20之间）。`

// 使用豆包 API 的配置示例
const chatOpenAi = new ChatOpenAI({
  model,
  apiKey,
  configuration: {
    baseURL,
  },
  temperature,
  streaming,
})

const responseFormat = z.object({
  punny_response: z.string(),
  weather_conditions: z.string().optional(),
})

const checkpointer = new MemorySaver()

const agent = createAgent({
  model: chatOpenAi,
  tools: [getWeather, getUserLocation, numberSheep],
  systemPrompt,
  responseFormat,
  checkpointer,
  middleware: [handleToolErrors],
})

// 检测用户输入是否需要数羊
function isSheepCountingRequest(content: string): boolean {
  const sheepKeywords = ['数羊', '睡不着', '失眠', '帮助入睡', '睡觉', '晚安']
  return sheepKeywords.some((keyword) => content.includes(keyword))
}

// 直接调用数羊工具
async function handleSheepCounting(content: string) {
  // 默认数20只羊
  const count = 1000
  const result = await numberSheep.invoke({ count })
  console.log('\n数羊功能已触发:')
  console.log('工具消息:', result)
  return result
}

// 使用示例
async function run() {
  try {
    console.log('正在处理请求...')

    const config = {
      configurable: { thread_id: '1' },
      context: { user_id: '1' },
    }

    // 测试数羊功能
    const userInput = '我睡不着，你能帮我数羊吗？'

    // 检查用户输入是否需要数羊
    if (isSheepCountingRequest(userInput)) {
      // 直接调用数羊工具
      await handleSheepCounting(userInput)
    } else {
      // 使用AI代理处理其他请求
      console.log('正在调用豆包 API...')
      const response = await agent.invoke(
        { messages: [{ role: 'user', content: userInput }] },
        config
      )

      console.log('\n豆包 API 响应成功:')
      response.messages.forEach((message) => {
        formatMsg(message)
      })
    }
  } catch (error: unknown) {
    console.error('\n调用豆包 API 时出错:')
    // 检查 error 是否为对象类型
    const errorObj = error as Record<string, unknown>
    if (errorObj.status === 401) {
      console.error('错误类型: 认证失败')
      console.error('解决方案: 请检查并替换为正确的豆包 API 密钥')
    } else if (errorObj.status === 404) {
      console.error('错误类型: 模型不存在')
      console.error('解决方案: 请检查并替换为正确的豆包模型名称')
    } else {
      console.error('错误信息:', errorObj.message || String(error))
      if (errorObj.lc_error_code) {
        console.error('LangChain 错误代码:', errorObj.lc_error_code)
      }
    }
  }
}

run()
