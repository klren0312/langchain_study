import { createDeepAgent, FilesystemBackend } from 'deepagents'
import { ChatOpenAI } from '@langchain/openai'
import * as dotenv from 'dotenv'

dotenv.config()

const apiKey = process.env.API_KEY
const modelName = process.env.MODEL_NAME
const baseURL = process.env.API_BASE_URL

const chatOpenAi = new ChatOpenAI({
  model: modelName,
  apiKey,
  configuration: {
    baseURL,
  },
})

;(async () => {
  try {
    console.log('创建FilesystemBackend...')
    const backend = new FilesystemBackend({ rootDir: process.cwd() })
    
    console.log('创建agent，skills配置为 ["/skills/"]')
    const agent = createDeepAgent({
      model: chatOpenAi,
      backend: backend,
      skills: ["/skills/"],
    })
    
    console.log('Agent创建成功！')
    console.log('Skills应该从以下路径加载:')
    console.log('- ' + process.cwd() + '/skills/')
  } catch (error) {
    console.error('错误:', error)
  }
})()