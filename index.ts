import { ChatOpenAI } from '@langchain/openai'
import dotenv from 'dotenv'
import {
  createAgent,
  summarizationMiddleware,
  providerStrategy,
} from 'langchain'
import * as z from 'zod'
import { MemorySaver } from '@langchain/langgraph'
import { getWeather } from './tools/getWeather'
import { getUserLocation } from './tools/getUserLocation'
import { numberSheep } from './tools/numberSheep'
import { formatMsg } from './utils/msgFormat'
import { loggingMiddleware } from './middlewares/loggingMiddleware'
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

如果用户提到需要数羊或需要帮助入睡，使用number_sheep工具并选择合适的数量（通常在50-100之间）。`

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

const responseFormat = providerStrategy(
  z.object({
    punny_response: z.string(),
    weather_conditions: z.string().optional(),
  })
)

const checkpointer = new MemorySaver()

const contextSchema = z.object({
  userName: z.string().describe('The username of the user'),
})

const agent = createAgent({
  model: chatOpenAi as any,
  tools: [getWeather, getUserLocation, numberSheep],
  systemPrompt,
  responseFormat,
  checkpointer,
  middleware: [
    handleToolErrors,
    loggingMiddleware,
    summarizationMiddleware({ model: chatOpenAi as any }),
  ],

  contextSchema,
})

// 使用示例
async function run() {
  try {
    console.log('正在处理请求...')

    const config = {
      configurable: { thread_id: '1' },
      context: { userName: '张三' },
    }

    // 测试数羊功能
    const userInput = '我睡不着，你能帮我数羊吗？'

    // 所有请求都通过AI代理处理
    console.log('正在调用豆包 API...')
    const response = await agent.invoke(
      { messages: [{ role: 'user', content: userInput }] },
      config
    )

    console.log('\n豆包 API 响应成功:')

    // 检查是否包含数羊工具的结果
    const hasSheepToolResult = response.messages.some(
      (message) => message.type === 'tool' && message.name === 'number_sheep'
    )

    if (hasSheepToolResult) {
      // 处理数羊工具的结果
      for (const message of response.messages) {
        if (message.type === 'tool' && message.name === 'number_sheep') {
          try {
            // 尝试解析数羊工具返回的数组
            let sheepArray = message.content
            if (typeof sheepArray === 'string') {
              sheepArray = JSON.parse(sheepArray)
            }

            if (Array.isArray(sheepArray)) {
              console.log('\n自定义数羊结果处理:')
              console.log(`共数了 ${sheepArray.length} 只羊:`)

              // 自定义逻辑：循环打印每只羊
              for (let index = 0; index < sheepArray.length; index++) {
                const sheep = sheepArray[index]
                console.log(`第 ${index + 1} 只: ${sheep}`)
                // 可以添加延时效果
                await new Promise((resolve) => setTimeout(resolve, 1000))
              }

              console.log('\n数羊完成，祝您晚安！')
              // 数羊处理完成后，跳过后续的AI消息处理
              return
            }
          } catch (error) {
            console.error('解析数羊结果失败:', error)
          }
        }
      }
    } else {
      // 没有数羊工具的结果，正常处理所有消息
      response.messages.forEach(async (message) => {
        formatMsg(message)
      })
    }
  } catch (error: unknown) {
    console.error('\n处理请求时出错:')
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
